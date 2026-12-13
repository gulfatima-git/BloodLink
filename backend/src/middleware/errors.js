import mongoose from 'mongoose';
import jwt from 'jsonwebtoken';
import {
  AppError,
  badRequest,
  conflict,
  notFound as missing,
  unauthorized,
  unprocessable,
} from '../utils/app-error.js';

const bodyErrors = new Map([
  ['entity.parse.failed', 'Invalid JSON body'],
  ['entity.too.large', 'Request body too large'],
  ['charset.unsupported', 'Unsupported charset'],
  ['encoding.unsupported', 'Unsupported content encoding'],
  ['request.size.invalid', 'Invalid request size'],
  ['request.aborted', 'Request aborted'],
]);

export function notFound(_req, _res, next) {
  return next(missing('Route not found'));
}

export function errorHandler(error, _req, res, next) {
  if (res.headersSent) return next(error);

  const { statusCode, code, message, details } = normalizeError(error);
  return res.status(statusCode).json({
    success: false,
    error: { code, message, ...(details === undefined ? {} : { details }) },
  });
}

function normalizeError(error) {
  if (error instanceof AppError) return error;
  if (bodyErrors.has(error?.type)) return badRequest(bodyErrors.get(error.type));
  if (error instanceof mongoose.Error.ValidationError) {
    return unprocessable(
      'Database validation failed',
      Object.keys(error.errors).map((path) => ({ path, message: 'Invalid value' })),
    );
  }
  if (error?.code === 11000) return conflict();
  if (error?.code === 121) return unprocessable('Database validation failed');
  if (error instanceof mongoose.Error.CastError) return badRequest('Invalid identifier');
  if (error instanceof jwt.JsonWebTokenError) return unauthorized('Invalid or expired token');

  return new AppError(500, 'INTERNAL_ERROR', 'Internal server error');
}
