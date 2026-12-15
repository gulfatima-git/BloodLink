import { z } from 'zod';
import { config } from '../config/env.js';

const numberInput = z.union([
  z.number(),
  z
    .string()
    .regex(/^\d+(?:\.\d+)?$/)
    .transform(Number),
]);

export const matchingQuerySchema = z.strictObject({
  radiusKm: numberInput
    .pipe(
      z
        .number()
        .positive()
        .max(config.MAX_SEARCH_RADIUS_KM, 'Exceeds the configured maximum search radius'),
    )
    .default(config.DEFAULT_SEARCH_RADIUS_KM),
  limit: numberInput.pipe(z.number().int().min(1).max(100, 'Must be at most 100')).default(20),
  page: numberInput
    .pipe(
      z
        .number()
        .int()
        .min(1)
        .max(Math.floor(Number.MAX_SAFE_INTEGER / 100)),
    )
    .default(1),
});
