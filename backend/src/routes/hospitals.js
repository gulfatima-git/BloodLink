import { Router } from 'express';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getCurrentProfile, updateHospitalProfile } from '../services/currentProfile.js';
import { forbidden } from '../utils/app-error.js';
import { sendSuccess } from '../utils/response.js';
import { hospitalPatchSchema } from '../validators/hospital.js';

export const hospitalRouter = Router();

function requireHospitalStaff(req, _res, next) {
  if (req.user.role !== 'hospital') return next(forbidden());
  return next();
}

hospitalRouter.get(
  '/me',
  authenticate,
  requireHospitalStaff,
  asyncHandler(async (req, res) =>
    sendSuccess(
      res.set('Cache-Control', 'no-store'),
      await getCurrentProfile(req.user, { requireHospital: true }),
    ),
  ),
);

hospitalRouter.patch(
  '/me',
  authenticate,
  requireHospitalStaff,
  validate(hospitalPatchSchema),
  asyncHandler(async (req, res) =>
    sendSuccess(
      res.set('Cache-Control', 'no-store'),
      await updateHospitalProfile(req.user, res.locals.validated.body),
    ),
  ),
);
