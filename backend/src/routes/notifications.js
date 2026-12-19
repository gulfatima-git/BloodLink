import { Router } from 'express';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize, requireOwnerOrAdmin } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  listNotifications,
  loadNotificationRecipientId,
  markNotificationRead,
} from '../services/notificationService.js';
import { maybeExpireOverdueRequests } from '../services/requestLifecycle.js';
import { badRequest } from '../utils/app-error.js';
import { sendSuccess } from '../utils/response.js';
import { listNotificationsQuery } from '../validators/requests.js';

export const notificationsRouter = Router();

const noStore = (res) => res.set('Cache-Control', 'no-store');
const anyActiveRole = authorize('donor', 'hospital', 'admin');

notificationsRouter.get(
  '/',
  authenticate,
  anyActiveRole,
  validate(listNotificationsQuery, 'query'),
  asyncHandler(async (req, res) => {
    // Polling clients hit this route, so expiry notifications appear without a cron job.
    await maybeExpireOverdueRequests();
    const { data, meta } = await listNotifications(req.user.id, res.locals.validated.query);
    return sendSuccess(noStore(res), data, { meta });
  }),
);

notificationsRouter.patch(
  '/:id/read',
  authenticate,
  anyActiveRole,
  (req, _res, next) =>
    /^[a-f\d]{24}$/i.test(req.params.id) ? next() : next(badRequest('Invalid identifier')),
  requireOwnerOrAdmin(loadNotificationRecipientId, { allowAdmin: false }),
  asyncHandler(async (req, res) => {
    const data = await markNotificationRead(req.user.id, req.params.id);
    return sendSuccess(noStore(res), data);
  }),
);
