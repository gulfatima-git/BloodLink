import { isObjectIdOrHexString } from 'mongoose';
import { badRequest, notFound } from './app-error.js';

/** Check a reference before writing it. Pass the session used for the related write. */
export async function assertExists(Model, id, { session } = {}) {
  if (!isObjectIdOrHexString(id)) throw badRequest('Invalid reference ID');

  const lookup = Model.exists({ _id: id });
  if (session) lookup.session(session);

  const result = await lookup;
  if (!result) throw notFound('Referenced record not found');
  return result;
}
