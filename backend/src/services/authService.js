import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { config } from '../config/env.js';
import { ACCOUNT_STATUSES, ROLES } from '../shared/constants.js';

const algorithm = 'HS256';

export function hashPassword(password) {
  if (bcrypt.truncates(password)) throw new RangeError('Password must be at most 72 bytes');
  return bcrypt.hash(password, config.BCRYPT_SALT_ROUNDS);
}

export function comparePassword(password, passwordHash) {
  if (bcrypt.truncates(password)) return Promise.resolve(false);
  return bcrypt.compare(password, passwordHash);
}

export function signToken(user) {
  return jwt.sign({ role: user.role, accountStatus: user.accountStatus }, config.JWT_SECRET, {
    algorithm,
    subject: String(user._id ?? user.id),
    expiresIn: config.JWT_EXPIRES_IN,
  });
}

export function verifyToken(token) {
  const claims = jwt.verify(token, config.JWT_SECRET, { algorithms: [algorithm] });
  if (
    typeof claims !== 'object' ||
    typeof claims.sub !== 'string' ||
    !/^[a-f\d]{24}$/i.test(claims.sub) ||
    !ROLES.includes(claims.role) ||
    !ACCOUNT_STATUSES.includes(claims.accountStatus) ||
    !Number.isSafeInteger(claims.iat) ||
    !Number.isSafeInteger(claims.exp) ||
    claims.exp <= claims.iat
  ) {
    throw new jwt.JsonWebTokenError('Invalid access token claims');
  }
  return claims;
}
