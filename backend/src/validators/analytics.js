import { z } from 'zod';

const dayMs = 86_400_000;
const utcInstant = z.iso.datetime().transform((value) => new Date(value));

export const analyticsQuerySchema = z
  .strictObject({
    from: utcInstant.optional(),
    to: utcInstant.optional(),
    city: z.string().trim().min(1).max(120).optional(),
  })
  .transform(({ from, to = new Date(), city }) => ({
    from: from ?? new Date(to.getTime() - 30 * dayMs),
    to,
    city,
  }))
  .superRefine(({ from, to }, ctx) => {
    if (from >= to) {
      ctx.addIssue({ code: 'custom', path: ['to'], message: 'Must be after from' });
    } else if (to.getTime() - from.getTime() > 366 * dayMs) {
      ctx.addIssue({
        code: 'custom',
        path: ['from'],
        message: 'Date range must be at most 366 days',
      });
    }
  });
