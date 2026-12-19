import { z } from 'zod';
import {
  BLOOD_GROUPS,
  REQUEST_STATUSES,
  REQUEST_URGENCIES,
  RESPONSE_STATUSES,
} from '../shared/constants.js';
import { MAX_BLOOD_UNITS } from '../shared/validation-rules.js';
import { profileLocationSchema } from './auth.js';

// Query strings arrive as text. Repeated keys arrive as arrays and fail these schemas with 422.
const MAX_PAGE = Math.floor(Number.MAX_SAFE_INTEGER / 100);
const wholeNumber = z.string().regex(/^\d+$/, 'Must be a positive integer').transform(Number);
const page = wholeNumber.pipe(z.number().int().min(1).max(MAX_PAGE)).default(1);
const limit = wholeNumber
  .pipe(z.number().int().min(1, 'Must be a positive integer').max(100, 'Must be at most 100'))
  .default(20);
const sortBy = (fields, fallback) =>
  z.enum(fields.flatMap((field) => [field, `-${field}`])).default(fallback);

const units = z
  .number()
  .int('Must be a positive integer')
  .min(1, 'Must be a positive integer')
  .max(MAX_BLOOD_UNITS, 'Must be at most 100');

// ISO 8601 UTC with an explicit Z, as the API contract requires.
const futureInstant = z.iso
  .datetime({ offset: false })
  .transform((value) => new Date(value))
  .refine((value) => value.getTime() > Date.now(), 'Expiry must be in the future');

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid identifier');
const note = z.string().trim().max(250);

export const listRequestsQuery = z.strictObject({
  page,
  limit,
  scope: z.enum(['open', 'mine', 'all']).default('open'),
  bloodGroup: z.enum(BLOOD_GROUPS).optional(),
  city: z.string().trim().min(1).max(120).optional(),
  urgency: z.enum(REQUEST_URGENCIES).optional(),
  status: z.enum(REQUEST_STATUSES).optional(),
  sort: sortBy(['createdAt', 'updatedAt', 'expiresAt'], '-createdAt'),
});

export const createRequestBody = z.strictObject({
  bloodGroup: z.enum(BLOOD_GROUPS),
  units,
  urgency: z.enum(REQUEST_URGENCIES),
  city: z.string().trim().min(1).max(120),
  location: profileLocationSchema,
  expiresAt: futureInstant,
});

const fieldEdit = z
  .strictObject({
    units: units.optional(),
    urgency: z.enum(REQUEST_URGENCIES).optional(),
    expiresAt: futureInstant.optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one field to update');

const cancellation = z.strictObject({ status: z.literal('cancelled'), note: note.optional() });

export const patchRequestBody = z.union([cancellation, fieldEdit]);

export const submitResponseBody = z.strictObject({ status: z.enum(RESPONSE_STATUSES) });

export const listResponsesQuery = z.strictObject({
  page,
  limit,
  status: z.enum(RESPONSE_STATUSES).optional(),
  sort: sortBy(['updatedAt'], '-updatedAt'),
});

export const fulfillBody = z.strictObject({
  confirmations: z
    .array(z.strictObject({ donorId: objectId, units }))
    .min(1, 'Provide at least one donor confirmation')
    .max(MAX_BLOOD_UNITS),
  note: note.optional(),
});

export const listNotificationsQuery = z.strictObject({
  page,
  limit,
  unread: z
    .enum(['true', 'false'], { error: 'Expected true or false' })
    .transform((value) => value === 'true')
    .optional(),
  sort: sortBy(['createdAt'], '-createdAt'),
});

// "confirmed" selects responses whose request recorded a donation from this donor.
export const listMyResponsesQuery = z.strictObject({
  page,
  limit,
  status: z.enum([...RESPONSE_STATUSES, 'confirmed']).optional(),
  sort: sortBy(['updatedAt'], '-updatedAt'),
});

export const listMyDonationsQuery = z.strictObject({
  page,
  limit,
  sort: sortBy(['confirmedAt'], '-confirmedAt'),
});

/** Convert "-field" into a stable Mongo sort with an ascending _id tie-breaker. */
export function toMongoSort(sort) {
  const descending = sort.startsWith('-');
  return { [descending ? sort.slice(1) : sort]: descending ? -1 : 1, _id: 1 };
}

export function pageMeta(page, limit, total) {
  return { page, limit, total, totalPages: Math.ceil(total / limit) };
}
