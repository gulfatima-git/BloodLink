// Only this vocabulary may cross the HTTP error boundary.
const errorsByStatus = new Map([
  [
    400,
    [
      'BAD_REQUEST',
      'Invalid request',
      'Invalid identifier',
      'Invalid reference ID',
      'Invalid JSON body',
      'Request body too large',
      'Unsupported charset',
      'Unsupported content encoding',
      'Invalid request size',
      'Request aborted',
      'Request contains an unsafe field name',
    ],
  ],
  [
    401,
    [
      'UNAUTHORIZED',
      'Authentication required',
      'Invalid or expired token',
      'Invalid credentials',
      'Account no longer exists',
    ],
  ],
  [
    403,
    [
      'FORBIDDEN',
      'Access forbidden',
      'Account suspended',
      'Account is not active',
      'Hospital approval required',
      'Hospital access unavailable',
      'Only the owning approved hospital can view these matches',
    ],
  ],
  [
    404,
    [
      'NOT_FOUND',
      'Resource not found',
      'Route not found',
      'Referenced record not found',
      'Donor profile not found',
      'Blood request not found',
    ],
  ],
  [
    409,
    [
      'CONFLICT',
      'Resource already exists',
      'An account with that email already exists',
      'Blood request is not active for matching',
    ],
  ],
  [
    422,
    [
      'VALIDATION_ERROR',
      'Validation failed',
      'Request validation failed',
      'Database validation failed',
      'Blood request needs a valid location for matching',
    ],
  ],
  [429, ['RATE_LIMITED', 'Too many auth requests']],
  [500, ['INTERNAL_ERROR', 'Internal server error']],
  [
    503,
    [
      'SERVICE_UNAVAILABLE',
      'Service unavailable',
      'Database unavailable',
      'Auth temporarily unavailable',
    ],
  ],
]);

const publicFields = new Set([
  'email',
  'password',
  'role',
  'donorProfile',
  'hospitalProfile',
  'bloodGroup',
  'city',
  'location',
  'locationVisible',
  'approximateLocation',
  'coordinates',
  'type',
  'phone',
  'name',
  'availability',
  'contactPreference',
  'units',
  'limit',
  'radiusKm',
  'unread',
]);
const fieldMessages = new Set([
  'Invalid value',
  'Invalid email address',
  'Invalid phone number',
  'Password must be at most 72 bytes',
  'Include a lowercase letter',
  'Include an uppercase letter',
  'Include a number',
  'Include a symbol',
  'Expected longitude and latitude in range',
  'Provide at least one profile field',
  'Supply only one location field',
  'Location sharing requires a point',
  'Must be a positive integer',
  'Must be at most 100',
  'Expected true or false',
  'Exceeds the configured maximum search radius',
]);
const matchingReasons = new Set([
  'expired',
  'cancelled',
  'fulfilled',
  'draft',
  'hidden',
  'inactive',
]);

function fieldPath(path) {
  if (typeof path !== 'string' || !path || path.length > 100) return '';
  return path.split('.').every((key) => publicFields.has(key) || /^\d{1,3}$/.test(key)) ? path : '';
}

export function publicError(error) {
  const status = errorsByStatus.has(error.statusCode) ? error.statusCode : 500;
  const [code, fallback, ...messages] = errorsByStatus.get(status);
  const message = messages.includes(error.message) ? error.message : fallback;
  const reason =
    status === 409 &&
    message === 'Blood request is not active for matching' &&
    matchingReasons.has(error.reason)
      ? error.reason
      : undefined;
  const details =
    status === 422 && Array.isArray(error.details)
      ? error.details.slice(0, 20).map((issue) => ({
          path: fieldPath(issue?.path),
          message: fieldMessages.has(issue?.message) ? issue.message : 'Invalid value',
        }))
      : [];
  return {
    status,
    body: {
      success: false,
      error: { code, message, ...(reason && { reason }), ...(details.length && { details }) },
    },
  };
}
