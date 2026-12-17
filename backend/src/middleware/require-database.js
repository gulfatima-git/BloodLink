import { connectDatabase } from '../config/db.js';
import { AppError } from '../utils/app-error.js';

export async function requireDatabase(_req, _res, next) {
  try {
    const connection = await connectDatabase();
    if (connection.readyState !== 1) throw new Error('MongoDB is disconnected');
  } catch {
    return next(new AppError(503, 'SERVICE_UNAVAILABLE', 'Database unavailable'));
  }

  return next();
}
