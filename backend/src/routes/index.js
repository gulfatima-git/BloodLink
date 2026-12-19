import { Router } from 'express';
import { z } from 'zod';
import { config } from '../config/env.js';
import { getHealth } from '../controllers/health.js';
import { asyncHandler } from '../middleware/async-handler.js';
import { requireDatabase } from '../middleware/require-database.js';
import { validate } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import { adminAuditRouter } from './adminAudit.js';
import { adminHospitalRouter } from './adminHospitals.js';
import { adminUsersRouter } from './adminUsers.js';
import { analyticsRouter } from './analytics.js';
import { authRouter } from './auth.js';
import { adminDonorRouter, donorRouter } from './donors.js';
import { hospitalRouter } from './hospitals.js';
import { matchesRouter } from './matches.js';
import { myDonationsRouter, myResponsesRouter } from './donorHistory.js';
import { notificationsRouter } from './notifications.js';
import { adminRequestsRouter, requestsRouter } from './requests.js';

export const apiRouter = Router();
apiRouter.use('/auth', authRouter);
apiRouter.use('/donors', donorRouter);
apiRouter.use('/hospitals', hospitalRouter);
apiRouter.use('/admin/audit-logs', adminAuditRouter);
apiRouter.use('/admin/donors', adminDonorRouter);
apiRouter.use('/admin/users', adminUsersRouter);
apiRouter.use('/admin/hospitals', adminHospitalRouter);
apiRouter.use('/admin/requests', adminRequestsRouter);
apiRouter.use('/admin', analyticsRouter);
apiRouter.use('/requests', matchesRouter);
apiRouter.use('/requests', requestsRouter);
apiRouter.use('/notifications', notificationsRouter);
apiRouter.use('/responses', myResponsesRouter);
apiRouter.use('/donations', myDonationsRouter);

apiRouter.get('/health', getHealth);
apiRouter.get('/health/ready', requireDatabase, getHealth);

if (config.NODE_ENV !== 'production') {
  const echoSchema = z.strictObject({ name: z.string().trim().min(1).max(80) });

  apiRouter.post(
    '/demo/echo',
    validate(echoSchema),
    asyncHandler(async (_req, res) => sendSuccess(res, res.locals.validated.body)),
  );
}
