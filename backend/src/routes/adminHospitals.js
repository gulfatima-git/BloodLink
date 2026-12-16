import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { approveHospital } from '../services/hospitalApproval.js';
import { badRequest } from '../utils/app-error.js';
import { sendSuccess } from '../utils/response.js';

const approvalBody = z.strictObject({ note: z.string().trim().max(250).optional() }).default({});
export const adminHospitalRouter = Router();

adminHospitalRouter.patch(
  '/:id/approve',
  authenticate,
  authorize('admin'),
  validate(approvalBody),
  asyncHandler(async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw badRequest('Invalid identifier');
    const result = await approveHospital(req.params.id, req.user.id, res.locals.validated.body);
    return sendSuccess(res.set('Cache-Control', 'no-store'), result);
  }),
);
