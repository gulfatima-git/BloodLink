import { createHmac } from 'node:crypto';
import { isIP } from 'node:net';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import { connectDatabase } from '../config/db.js';
import { config } from '../config/env.js';
import { AppError } from '../utils/app-error.js';
import { asyncHandler } from './async-handler.js';

const windowMs = 60_000;
const limit = 10;
const onVercel = process.env.VERCEL === '1';
const rateLimitError = () => new AppError(429, 'RATE_LIMITED', 'Too many auth requests');
let ttlIndex;

const sharedLimiter = asyncHandler(async (req, res, next) => {
  const forwarded = onVercel ? req.get('x-vercel-forwarded-for')?.split(',')[0].trim() : '';
  const ip = isIP(forwarded) ? forwarded : req.ip;
  const resetAt = (Math.floor(Date.now() / windowMs) + 1) * windowMs;
  const key = createHmac('sha256', config.JWT_SECRET)
    .update(`${ipKeyGenerator(ip ?? 'unknown')}:${resetAt}`)
    .digest('hex');

  let bucket;
  try {
    const connection = await connectDatabase();
    const collection = connection.db.collection('auth_rate_limits');
    ttlIndex ??= collection
      .createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 })
      .catch((error) => {
        ttlIndex = undefined;
        throw error;
      });
    await ttlIndex;

    const update = { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(resetAt) } };
    try {
      bucket = await collection.findOneAndUpdate({ _id: key }, update, {
        upsert: true,
        returnDocument: 'after',
      });
    } catch (error) {
      if (error.code !== 11000) throw error;
      // Another invocation inserted the same bucket first.
      bucket = await collection.findOneAndUpdate({ _id: key }, update, {
        returnDocument: 'after',
      });
    }
  } catch {
    return next(new AppError(503, 'SERVICE_UNAVAILABLE', 'Auth temporarily unavailable'));
  }

  if (bucket.count > limit) {
    res.set('Retry-After', String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))));
    return next(rateLimitError());
  }

  return next();
});

export const authRateLimit =
  onVercel || config.NODE_ENV === 'production'
    ? sharedLimiter
    : rateLimit({
        windowMs,
        limit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        handler: (_req, _res, next) => next(rateLimitError()),
      });
