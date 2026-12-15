import { Router } from 'express';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { findMatchesForRequest } from '../services/matchingService.js';
import { sendSuccess } from '../utils/response.js';
import { matchingQuerySchema } from '../validators/matching.js';

export const matchesRouter = Router();
matchesRouter.get(
  '/:id/matches',
  authenticate,
  authorize('hospital', 'admin'),
  validate(matchingQuerySchema, 'query'),
  asyncHandler(async (req, res) => {
    const { matches, meta } = await findMatchesForRequest(req.params.id, {
      ...res.locals.validated.query,
      caller: req.user,
    });
    return sendSuccess(res.set('Cache-Control', 'no-store'), matches, { meta });
  }),
);
