import { Router } from 'express';
import { Donor, User } from '../models/index.js';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { badRequest, notFound, unprocessable, unauthorized } from '../utils/app-error.js';
import { approximateLocation } from '../utils/geo.js';
import { sendSuccess } from '../utils/response.js';
import { toAdminDonorDTO, toOwnerDonorDTO } from '../utils/serializers.js';
import { donorPatchSchema } from '../validators/donor.js';

export const donorRouter = Router();
const owner = authorize('donor');

donorRouter.get(
  '/me',
  authenticate,
  owner,
  asyncHandler(async (req, res) => {
    const donor = await Donor.findOne({ userId: req.user.id }).select('+phone');
    if (!donor) throw notFound('Donor profile not found');
    return sendSuccess(res, { ...toOwnerDonorDTO(donor), ...res.locals.accountIdentity });
  }),
);

donorRouter.patch(
  '/me',
  authenticate,
  owner,
  validate(donorPatchSchema),
  asyncHandler(async (req, res) => {
    const {
      fullName,
      availability,
      location,
      approximateLocation: areaPoint,
      ...fields
    } = res.locals.validated.body;
    const point = location === undefined ? areaPoint : location;
    const updated = await Donor.db.transaction(async (session) => {
      const donor = await Donor.findOne({ userId: req.user.id }).select('+phone').session(session);
      if (!donor) throw notFound('Donor profile not found');
      const oldAvailability = donor.availability;
      const oldVisibility = donor.locationVisible;
      donor.set(fields);
      if (availability !== undefined) donor.availability = availability === 'available';
      if (point !== undefined) donor.location = point === null ? null : approximateLocation(point);
      if (donor.locationVisible && !donor.location) {
        throw unprocessable('Request validation failed', [
          { path: 'approximateLocation', message: 'Location sharing requires a point' },
        ]);
      }
      if (oldAvailability !== donor.availability || oldVisibility !== donor.locationVisible) {
        donor.consentUpdatedAt = new Date();
      }
      if (donor.isModified()) await donor.save({ session });
      if (fullName !== undefined) {
        const result = await User.updateOne(
          { _id: req.user.id, role: 'donor', accountStatus: 'active' },
          { $set: { name: fullName } },
          { session },
        );
        if (!result.matchedCount) throw unauthorized('Account no longer available');
      }
      return {
        ...toOwnerDonorDTO(donor),
        ...res.locals.accountIdentity,
        ...(fullName !== undefined && { fullName }),
      };
    });
    return sendSuccess(res, updated);
  }),
);

export const adminDonorRouter = Router();
adminDonorRouter.get(
  '/:id',
  authenticate,
  authorize('admin'),
  asyncHandler(async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw badRequest('Invalid identifier');
    const donor = await Donor.findById(req.params.id).select(
      'bloodGroup city availability locationVisible contactPreference consentUpdatedAt updatedAt',
    );
    if (!donor) throw notFound('Donor profile not found');
    return sendSuccess(res, toAdminDonorDTO(donor));
  }),
);
