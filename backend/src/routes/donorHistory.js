import { Router } from 'express';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { listMyDonations, listMyResponses } from '../services/responseService.js';
import { sendSuccess } from '../utils/response.js';
import { listMyDonationsQuery, listMyResponsesQuery } from '../validators/requests.js';

const noStore = (res) => res.set('Cache-Control', 'no-store');

export const myResponsesRouter = Router();
myResponsesRouter.get(
  '/me',
  authenticate,
  authorize('donor'),
  validate(listMyResponsesQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { data, meta } = await listMyResponses({
      caller: req.user,
      query: res.locals.validated.query,
    });
    return sendSuccess(noStore(res), data, { meta });
  }),
);

export const myDonationsRouter = Router();
myDonationsRouter.get(
  '/me',
  authenticate,
  authorize('donor'),
  validate(listMyDonationsQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { data, meta } = await listMyDonations({
      caller: req.user,
      query: res.locals.validated.query,
    });
    return sendSuccess(noStore(res), data, { meta });
  }),
);
