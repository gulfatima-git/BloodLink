import { connectDatabase } from '../config/db.js';
import { Hospital, User } from '../models/index.js';
import { verifyToken } from '../services/authService.js';
import { AppError, forbidden, notFound, unauthorized } from '../utils/app-error.js';
import { asyncHandler } from './async-handler.js';

export const authenticate = asyncHandler(async (req, res, next) => {
  const bearer = /^Bearer ([^\s,]+)$/i.exec(req.get('authorization') ?? '');
  if (!bearer) throw unauthorized();

  let claims;
  try {
    claims = verifyToken(bearer[1]);
  } catch {
    throw unauthorized('Invalid or expired token');
  }

  try {
    const connection = await connectDatabase();
    if (connection.readyState !== 1) throw new Error('Database unavailable');
  } catch {
    throw new AppError(503, 'SERVICE_UNAVAILABLE', 'Database unavailable');
  }

  const user = await User.findById(claims.sub).select('_id role accountStatus name email').lean();
  if (!user) throw unauthorized('Account no longer exists');
  if (user.accountStatus === 'suspended') throw forbidden('Account suspended');
  req.user = { id: String(user._id), role: user.role, accountStatus: user.accountStatus };
  res.locals.accountIdentity = { fullName: user.name ?? '', email: user.email };
  return next();
});

function activeCaller(req) {
  if (!req.user) throw unauthorized();
  if (req.user.accountStatus !== 'active') throw forbidden('Account is not active');
  return req.user;
}

export function authorize(...roles) {
  return asyncHandler((req, _res, next) => {
    if (!roles.includes(activeCaller(req).role)) throw forbidden();
    return next();
  });
}

function findHospital(userId, hospitalId, allowPending = false) {
  return Hospital.findOne({
    staffUserIds: userId,
    approvalStatus: allowPending ? { $in: ['approved', 'pending'] } : 'approved',
    ...(hospitalId == null ? {} : { _id: hospitalId }),
  })
    .select('_id')
    .lean();
}

export const requireApprovedHospital = asyncHandler(async (req, _res, next) => {
  const user = activeCaller(req);
  if (user.role !== 'hospital') throw forbidden();
  const hospital = await findHospital(user.id);
  if (!hospital) throw forbidden('Hospital approval required');
  req.hospital = { id: String(hospital._id) };
  return next();
});

const authorizeActiveRequestRead = authorize('hospital', 'admin', 'donor');
export const authorizeRequestRead = (req, res, next) => {
  if (req.user?.role === 'hospital' && req.user.accountStatus === 'pending') return next();
  return authorizeActiveRequestRead(req, res, next);
};

export const requireDraftHospital = asyncHandler(async (req, _res, next) => {
  if (req.user.role !== 'hospital') throw forbidden();
  const hospital = await findHospital(req.user.id, null, true);
  if (!hospital) throw forbidden();
  req.hospital = { id: String(hospital._id) };
  return next();
});

/** Resolve ownership from persisted resource data. Return null for a missing resource. */
export function requireOwnerOrAdmin(
  resolveOwnerId,
  { ownerType = 'user', allowAdmin = true, allowPending = false } = {},
) {
  if (!['user', 'hospital'].includes(ownerType)) throw new TypeError('Invalid resource owner type');
  return asyncHandler(async (req, _res, next) => {
    const user = allowPending && req.user?.role === 'hospital' && req.user.accountStatus === 'pending'
      ? req.user
      : activeCaller(req);
    const ownerId = await resolveOwnerId(req);
    if (ownerId == null) throw notFound();
    if (allowAdmin && user.role === 'admin') return next();
    if (ownerType === 'hospital') {
      if (user.role !== 'hospital') throw forbidden();
      const hospital = await findHospital(user.id, ownerId, allowPending && user.accountStatus === 'pending');
      if (!hospital) throw notFound();
      req.hospital = { id: String(hospital._id) };
    } else if (String(ownerId) !== user.id) {
      throw notFound();
    }
    return next();
  });
}
