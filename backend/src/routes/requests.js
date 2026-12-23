import { z } from 'zod';
import { Router } from 'express';
import { asyncHandler } from '../middleware/async-handler.js';
import {
  authenticate,
  authorize,
  requireApprovedHospital,
  requireDraftHospital,
  authorizeRequestRead,
  requireOwnerOrAdmin,
} from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { fulfillRequest } from '../services/fulfillmentService.js';
import { expireOverdueRequests, maybeExpireOverdueRequests } from '../services/requestLifecycle.js';
import {
  createRequest,
  getRequest,
  listRequests,
  loadRequestHospitalId,
  publishDraft,
  setRequestVisibility,
  updateRequest,
} from '../services/requestService.js';
import {
  listResponsesForRequest,
  notifyUnconfirmedDonors,
  submitResponse,
} from '../services/responseService.js';
import { badRequest } from '../utils/app-error.js';
import { sendSuccess } from '../utils/response.js';
import {
  createRequestBody,
  fulfillBody,
  listRequestsQuery,
  listResponsesQuery,
  patchRequestBody,
  submitResponseBody,
} from '../validators/requests.js';

export const requestsRouter = Router();

const noStore = (res) => res.set('Cache-Control', 'no-store');
const validId = (req, _res, next) =>
  /^[a-f\d]{24}$/i.test(req.params.id) ? next() : next(badRequest('Invalid identifier'));
const hospitalOwnerOnly = requireOwnerOrAdmin(loadRequestHospitalId, {
  ownerType: 'hospital',
  allowAdmin: false,
});
const hospitalOwnerOrAdmin = requireOwnerOrAdmin(loadRequestHospitalId, { ownerType: 'hospital' });
const sweep = asyncHandler(async (_req, _res, next) => {
  await maybeExpireOverdueRequests();
  return next();
});

requestsRouter.get(
  '/',
  authenticate,
  authorizeRequestRead,
  validate(listRequestsQuery, 'query'),
  sweep,
  asyncHandler(async (req, res) => {
    const { data, meta } = await listRequests({
      caller: req.user,
      query: res.locals.validated.query,
    });
    return sendSuccess(noStore(res), data, { meta });
  }),
);

requestsRouter.post(
  '/',
  authenticate,
  authorize('hospital'),
  requireApprovedHospital,
  validate(createRequestBody),
  asyncHandler(async (req, res) => {
    const data = await createRequest({
      caller: req.user,
      hospitalId: req.hospital.id,
      body: res.locals.validated.body,
    });
    return sendSuccess(noStore(res), data, { statusCode: 201 });
  }),
);

requestsRouter.post(
  '/drafts',
  authenticate,
  requireDraftHospital,
  validate(createRequestBody),
  asyncHandler(async (req, res) => {
    const data = await createRequest({
      caller: req.user,
      hospitalId: req.hospital.id,
      body: res.locals.validated.body,
      status: 'draft',
    });
    return sendSuccess(noStore(res), data, { statusCode: 201 });
  }),
);

requestsRouter.post(
  '/:id/publish',
  authenticate,
  authorize('hospital'),
  validId,
  hospitalOwnerOnly,
  asyncHandler(async (req, res) => {
    const data = await publishDraft({ caller: req.user, requestId: req.params.id });
    return sendSuccess(noStore(res), data);
  }),
);

requestsRouter.get(
  '/:id',
  authenticate,
  authorizeRequestRead,
  validId,
  asyncHandler(async (req, res) => {
    const data = await getRequest({ caller: req.user, requestId: req.params.id });
    return sendSuccess(noStore(res), data);
  }),
);

requestsRouter.patch(
  '/:id',
  authenticate,
  validId,
  requireOwnerOrAdmin(loadRequestHospitalId, { ownerType: 'hospital', allowPending: true }),
  validate(patchRequestBody),
  asyncHandler(async (req, res) => {
    const data = await updateRequest({
      caller: req.user,
      requestId: req.params.id,
      body: res.locals.validated.body,
    });
    return sendSuccess(noStore(res), data);
  }),
);

requestsRouter.post(
  '/:id/responses',
  authenticate,
  authorize('donor'),
  validId,
  validate(submitResponseBody),
  asyncHandler(async (req, res) => {
    const { data, created } = await submitResponse({
      caller: req.user,
      requestId: req.params.id,
      status: res.locals.validated.body.status,
    });
    return sendSuccess(noStore(res), data, { statusCode: created ? 201 : 200 });
  }),
);

requestsRouter.get(
  '/:id/responses',
  authenticate,
  authorize('hospital', 'admin'),
  validId,
  hospitalOwnerOrAdmin,
  validate(listResponsesQuery, 'query'),
  asyncHandler(async (req, res) => {
    const { data, meta } = await listResponsesForRequest({
      requestId: req.params.id,
      query: res.locals.validated.query,
    });
    return sendSuccess(noStore(res), data, { meta });
  }),
);

requestsRouter.post(
  '/:id/fulfill',
  authenticate,
  authorize('hospital'),
  validId,
  hospitalOwnerOnly,
  validate(fulfillBody),
  asyncHandler(async (req, res) => {
    const { confirmations, note } = res.locals.validated.body;
    const { request, donations, alreadyFulfilled } = await fulfillRequest(req.params.id, {
      actor: req.user,
      confirmations,
      note,
    });
    if (!alreadyFulfilled) {
      await notifyUnconfirmedDonors(
        request._id,
        donations.map(({ donorId }) => donorId),
        request.bloodGroup,
      ).catch((error) =>
        console.error('Fulfillment follow-up notifications failed:', error.message),
      );
    }
    return sendSuccess(noStore(res), {
      request: { id: String(request._id), status: request.status, units: request.units },
      donations: donations.map((donation) => ({
        id: String(donation._id),
        requestId: String(donation.requestId),
        donorId: String(donation.donorId),
        units: donation.units,
        confirmedAt: donation.confirmedAt,
        recordedBy: String(donation.recordedBy),
      })),
      alreadyFulfilled,
    });
  }),
);

/** Admin-triggered expiry sweep, also usable by a scheduler. Read-time expiry already applies. */
export const adminRequestsRouter = Router();
adminRequestsRouter.post(
  '/expire-overdue',
  authenticate,
  authorize('admin'),
  asyncHandler(async (_req, res) => {
    return sendSuccess(noStore(res), await expireOverdueRequests({ limit: 100 }));
  }),
);

adminRequestsRouter.patch(
  '/:id/visibility',
  authenticate,
  authorize('admin'),
  validId,
  validate(z.strictObject({ hidden: z.boolean() })),
  asyncHandler(async (req, res) => {
    const result = await setRequestVisibility({
      actorId: req.user.id,
      requestId: req.params.id,
      hidden: res.locals.validated.body.hidden,
    });
    return sendSuccess(noStore(res), result);
  }),
);
