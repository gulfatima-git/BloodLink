import { z } from 'zod';
import { PHONE_PATTERN } from '../shared/validation-rules.js';
import { profileLocationSchema } from './auth.js';

const text = (max) => z.string().trim().min(1).max(max).optional();

export const hospitalPatchSchema = z
  .strictObject({
    fullName: text(120),
    hospitalName: text(150),
    phone: z.string().trim().max(32).regex(PHONE_PATTERN, 'Invalid phone number').optional(),
    address: text(250),
    city: text(120),
    area: text(120),
    location: profileLocationSchema.optional(),
    licenseNumber: text(120),
  })
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one profile field');
