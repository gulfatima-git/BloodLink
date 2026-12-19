import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler } from '../middleware/async-handler.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { AuditLog, Hospital, User } from '../models/index.js';
import { ACCOUNT_STATUSES, ROLES } from '../shared/constants.js';
import { badRequest, conflict, forbidden, notFound } from '../utils/app-error.js';
import { sendSuccess } from '../utils/response.js';

const pageNumber = (max) =>
  z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(max));
const querySchema = z.strictObject({
  page: pageNumber(Math.floor(Number.MAX_SAFE_INTEGER / 100)).default(1),
  limit: pageNumber(100).default(20),
  role: z.enum(ROLES).optional(),
  accountStatus: z.enum(ACCOUNT_STATUSES).optional(),
});
const statusSchema = z.strictObject({ accountStatus: z.enum(['active', 'suspended']) });
const adminOnly = authorize('admin');

export const adminUsersRouter = Router();

adminUsersRouter.get(
  '/',
  authenticate,
  adminOnly,
  validate(querySchema, 'query'),
  asyncHandler(async (_req, res) => {
    const { page, limit, ...filters } = res.locals.validated.query;
    const [users, total] = await Promise.all([
      User.find(filters)
        .select('name email role accountStatus')
        .sort({ _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      User.countDocuments(filters),
    ]);
    return sendSuccess(
      res.set('Cache-Control', 'no-store'),
      users.map((user) => ({
        id: String(user._id),
        fullName: user.name ?? '',
        email: user.email,
        role: user.role,
        accountStatus: user.accountStatus,
      })),
      { meta: { page, limit, total, totalPages: Math.ceil(total / limit) } },
    );
  }),
);

adminUsersRouter.patch(
  '/:id/status',
  authenticate,
  adminOnly,
  validate(statusSchema),
  asyncHandler(async (req, res) => {
    if (!/^[a-f\d]{24}$/i.test(req.params.id)) throw badRequest('Invalid identifier');
    const { accountStatus } = res.locals.validated.body;
    const data = await User.db.transaction(async (session) => {
      const user = await User.findById(req.params.id).session(session);
      if (!user) throw notFound('User not found');
      if (user.role === 'admin') throw forbidden('Admin accounts cannot be changed here');
      const previous = user.accountStatus;
      if (previous === accountStatus) return { id: String(user._id), accountStatus };
      if (previous === 'pending') throw conflict('Pending accounts must complete approval first');
      if (accountStatus === 'active' && user.role === 'hospital') {
        const approved = await Hospital.exists({
          staffUserIds: user._id,
          approvalStatus: 'approved',
        }).session(session);
        if (!approved) throw conflict('Hospital approval required');
      }

      user.accountStatus = accountStatus;
      await user.save({ session });
      await AuditLog.create(
        [
          {
            actorId: req.user.id,
            action: accountStatus === 'active' ? 'user.reactivated' : 'user.suspended',
            entityType: 'user',
            entityId: user._id,
            before: { accountStatus: previous },
            after: { accountStatus },
          },
        ],
        { session },
      );
      return { id: String(user._id), accountStatus };
    });
    return sendSuccess(res.set('Cache-Control', 'no-store'), data);
  }),
);
