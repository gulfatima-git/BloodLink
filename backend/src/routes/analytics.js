import { Router } from 'express';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { getAnalyticsReport } from '../services/analyticsService.js';
import { sendSuccess } from '../utils/response.js';
import { analyticsQuerySchema } from '../validators/analytics.js';

export const analyticsRouter = Router();
analyticsRouter.get(
  '/analytics',
  authenticate,
  authorize('admin'),
  validate(analyticsQuerySchema, 'query'),
  asyncHandler(async (_req, res) => {
    const report = await getAnalyticsReport(res.locals.validated.query);
    return sendSuccess(res.set('Cache-Control', 'no-store'), report);
  }),
);
