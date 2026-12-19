import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AuditLog, User } from '../models/index.js';
import { AUDIT_ENTITY_TYPES } from '../shared/constants.js';
import { sendSuccess } from '../utils/response.js';

const pageNumber = (max) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const querySchema = z.strictObject({
  page: pageNumber(Math.floor(Number.MAX_SAFE_INTEGER / 100)).default(1),
  limit: pageNumber(100).default(20),
  entityType: z.enum(AUDIT_ENTITY_TYPES).optional(),
});

export const adminAuditRouter = Router();

adminAuditRouter.get(
  '/',
  authenticate,
  authorize('admin'),
  validate(querySchema, 'query'),
  asyncHandler(async (_req, res) => {
    const { page, limit, entityType } = res.locals.validated.query;
    const filter = entityType ? { entityType } : {};
    const [events, total] = await Promise.all([
      AuditLog.find(filter)
        .select('actorId action entityType entityId timestamp')
        .sort({ timestamp: -1, _id: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AuditLog.countDocuments(filter),
    ]);

    const actorIds = [
      ...new Set(events.flatMap(({ actorId }) => (actorId ? [String(actorId)] : []))),
    ];
    const actors = actorIds.length
      ? await User.find({ _id: { $in: actorIds } })
          .select('name')
          .lean()
      : [];
    const names = new Map(actors.map((actor) => [String(actor._id), actor.name]));
    const data = events.map(({ _id, actorId, action, entityType, entityId, timestamp }) => ({
      id: String(_id),
      actorName: actorId ? names.get(String(actorId)) || 'Unknown user' : 'System',
      action,
      entityType,
      entityId: String(entityId),
      timestamp,
    }));

    return sendSuccess(res.set('Cache-Control', 'no-store'), data, {
      meta: { page, limit, total, totalPages: Math.ceil(total / limit) },
    });
  }),
);
