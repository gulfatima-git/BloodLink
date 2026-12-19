import { Buffer } from 'node:buffer';
import { z } from 'zod';
import { BLOOD_GROUPS } from '../shared/constants.js';
import { EMAIL_PATTERN, PHONE_PATTERN } from '../shared/validation-rules.js';
import { isValidCoordinates } from '../utils/geo.js';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .max(254)
  .regex(EMAIL_PATTERN, 'Invalid email address');
const password = z
  .string()
  .min(1)
  .refine((value) => Buffer.byteLength(value) <= 72, 'Password must be at most 72 bytes');
const strongPassword = password
  .min(8)
  .regex(/[a-z]/, 'Include a lowercase letter')
  .regex(/[A-Z]/, 'Include an uppercase letter')
  .regex(/[0-9]/, 'Include a number')
  .regex(/[^A-Za-z0-9\s]/, 'Include a symbol');
const city = z.string().trim().min(1).max(120);
export const profileLocationSchema = z.strictObject({
  type: z.literal('Point'),
  coordinates: z
    .tuple([z.number(), z.number()])
    .refine(
      (coordinates) => isValidCoordinates(coordinates),
      'Expected longitude and latitude in range',
    ),
});

const fullName = z.string().trim().min(1).max(120).optional();

export const registerSchema = z.discriminatedUnion('role', [
  z.strictObject({
    email,
    password: strongPassword,
    fullName,
    role: z.literal('donor'),
    donorProfile: z.strictObject({
      bloodGroup: z.enum(BLOOD_GROUPS),
      city,
      location: profileLocationSchema.optional(),
      phone: z.string().trim().max(32).regex(PHONE_PATTERN, 'Invalid phone number').optional(),
    }),
  }),
  z.strictObject({
    email,
    password: strongPassword,
    fullName,
    role: z.literal('hospital'),
    hospitalProfile: z.strictObject({
      name: z.string().trim().min(1).max(150),
      city,
      location: profileLocationSchema,
    }),
  }),
]);

export const loginSchema = z.strictObject({ email, password });
