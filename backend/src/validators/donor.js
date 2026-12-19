import { z } from 'zod';
import { BLOOD_GROUPS, CONTACT_PREFERENCES } from '../shared/constants.js';
import { PHONE_PATTERN } from '../shared/validation-rules.js';
import { isValidCoordinates } from '../utils/geo.js';

const point = z
  .strictObject({
    type: z.literal('Point'),
    coordinates: z
      .tuple([z.number(), z.number()])
      .refine(
        (coordinates) => isValidCoordinates(coordinates),
        'Expected longitude and latitude in range',
      ),
  })
  .nullable()
  .optional();

export const donorPatchSchema = z
  .strictObject({
    fullName: z.string().trim().min(1).max(120).optional(),
    bloodGroup: z.enum(BLOOD_GROUPS).optional(),
    availability: z.enum(['available', 'unavailable']).optional(),
    locationVisible: z.boolean().optional(),
    city: z.string().trim().min(1).max(120).optional(),
    location: point,
    approximateLocation: point,
    contactPreference: z.enum(CONTACT_PREFERENCES).optional(),
    phone: z.string().trim().max(32).regex(PHONE_PATTERN).nullable().optional(),
  })
  .refine((body) => Object.keys(body).length > 0, 'Provide at least one profile field')
  .refine(
    ({ location, approximateLocation }) =>
      location === undefined || approximateLocation === undefined,
    { path: ['approximateLocation'], message: 'Supply only one location field' },
  );
