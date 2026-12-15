import { badRequest } from '../utils/app-error.js';

const unsafeKey = /[$.]|(?:^|\[)(?:__proto__|constructor|prototype)(?:\[|\]|$)/;

export function rejectUnsafeInput(req, _res, next) {
  const pending = [req.body, req.query];
  while (pending.length) {
    const value = pending.pop();
    if (!value || typeof value !== 'object') continue;
    for (const [key, child] of Object.entries(value)) {
      if (unsafeKey.test(key)) {
        return next(badRequest('Request contains an unsafe field name'));
      }
      if (child && typeof child === 'object') pending.push(child);
    }
  }
  return next();
}
