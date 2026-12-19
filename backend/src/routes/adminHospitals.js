import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { Hospital } from '../models/index.js';
import { HOSPITAL_APPROVAL_STATUSES } from '../shared/constants.js';
import { validate } from '../middleware/validate.js';
import { approveHospital, rejectHospital } from '../services/hospitalApproval.js';
import { badRequest } from '../utils/app-error.js';
import { sendSuccess } from '../utils/response.js';

const decisionBody = z.strictObject({ note: z.string().trim().max(250).optional() }).default({});
export const adminHospitalRouter = Router();

const pageNumber = (max) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const listQuery = z.strictObject({
  page: pageNumber(Math.floor(Number.MAX_SAFE_INTEGER / 100)).default(1),
  limit: pageNumber(100).default(20),
  approvalStatus: z.enum(HOSPITAL_APPROVAL_STATUSES).optional(),
});

adminHospitalRouter.get(
  '/',
  authenticate,
  authorize('admin'),
  validate(listQuery, 'query'),
  asyncHandler(async (_req, res) => {
    const { page, limit, approvalStatus } = res.locals.validated.query;
    const filter = approvalStatus ? { approvalStatus } : {};
    const [hospitals, total] = await Promise.all([
      Hospital.find(filter)
        .select('name city approvalStatus')
        .sort({ name: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Hospital.countDocuments(filter),
    ]);
    const data = hospitals.map(({ _id, name, city, approvalStatus }) => ({
      id: String(_id),
      name,
      city,
      approvalStatus,
    }));
    return sendSuccess(res.set('Cache-Control', 'no-store'), data, {
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }),
);

for (const [action, decide] of [
  ['approve', approveHospital],
  ['reject', rejectHospital],
]) {
  adminHospitalRouter.patch(
    '/:id/' + action,
    authenticate,
    authorize('admin'),
    validate(decisionBody),
    asyncHandler(async (req, res) => {
      if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw badRequest('Invalid identifier');
      const result = await decide(req.params.id, req.user.id, res.locals.validated.body);
      return sendSuccess(res.set('Cache-Control', 'no-store'), result);
    }),
  );
}
