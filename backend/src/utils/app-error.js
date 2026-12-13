export class AppError extends Error {
  constructor(statusCode, code, message, details) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

export const badRequest = (message = 'Invalid request', details) =>
  new AppError(400, 'BAD_REQUEST', message, details);
export const unauthorized = (message = 'Authentication required', details) =>
  new AppError(401, 'UNAUTHORIZED', message, details);
export const forbidden = (message = 'Access forbidden', details) =>
  new AppError(403, 'FORBIDDEN', message, details);
export const notFound = (message = 'Resource not found', details) =>
  new AppError(404, 'NOT_FOUND', message, details);
export const conflict = (message = 'Resource already exists', details) =>
  new AppError(409, 'CONFLICT', message, details);
export const unprocessable = (message = 'Validation failed', details) =>
  new AppError(422, 'VALIDATION_ERROR', message, details);
