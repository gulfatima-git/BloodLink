import { unprocessable } from '../utils/app-error.js';
import { asyncHandler } from './async-handler.js';

export function validate(schema, source = 'body') {
  if (!['body', 'params', 'query'].includes(source)) {
    throw new TypeError('Validation source must be body, params, or query');
  }

  return asyncHandler(async (req, res, next) => {
    const result = await schema.safeParseAsync(req[source]);

    if (!result.success) {
      return next(
        unprocessable(
          'Request validation failed',
          result.error.issues.map(({ path, message }) => ({ path: path.join('.'), message })),
        ),
      );
    }

    res.locals.validated ??= {};
    res.locals.validated[source] = result.data;
    return next();
  });
}
