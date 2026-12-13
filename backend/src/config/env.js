import { URL } from 'node:url';
import 'dotenv/config';
import { z } from 'zod';

const fromEnv = (value) => (typeof value === 'string' ? value.trim() || undefined : value);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    MONGODB_URI: z.string().regex(/^mongodb(?:\+srv)?:\/\//, 'Expected a MongoDB URI'),
    DB_NAME: z.string().regex(/^[a-zA-Z0-9_-]{1,63}$/, 'Expected a database name'),
    JWT_SECRET: z.string().min(32, 'Use a random secret of at least 32 characters'),
    JWT_EXPIRES_IN: z
      .string()
      .regex(/^[1-9]\d*[smhd]$/, 'Use a duration such as 1h')
      .default('1h'),
    BCRYPT_SALT_ROUNDS: z.coerce.number().int().min(4).max(16).default(12),
    CORS_ORIGINS: z
      .string()
      .default('')
      .transform((value) =>
        value
          .split(',')
          .map((origin) => origin.trim())
          .filter(Boolean),
      )
      .pipe(
        z.array(
          z.string().refine((value) => {
            const url = URL.parse(value);
            return url && ['http:', 'https:'].includes(url.protocol) && url.origin === value;
          }, 'Expected an HTTP(S) origin without a path or trailing slash'),
        ),
      ),
    DEFAULT_SEARCH_RADIUS_KM: z.coerce.number().positive().default(10),
    MAX_SEARCH_RADIUS_KM: z.coerce.number().positive().default(50),
    LOG_LEVEL: z.enum(['error', 'warn', 'info', 'debug', 'silent']).default('info'),
  })
  .refine((values) => values.DEFAULT_SEARCH_RADIUS_KM <= values.MAX_SEARCH_RADIUS_KM, {
    path: ['DEFAULT_SEARCH_RADIUS_KM'],
    message: 'Must be no greater than MAX_SEARCH_RADIUS_KM',
  });

const input = Object.fromEntries(
  Object.keys(schema.shape).map((key) => [key, fromEnv(process.env[key])]),
);
const result = schema.safeParse(input);

if (!result.success) {
  const errors = result.error.issues.map(({ path, message }) => {
    const key = path[0];
    return `${path.join('.')}: ${input[key] === undefined ? 'required' : message}`;
  });
  throw new Error(`Invalid environment configuration:\n${errors.join('\n')}`);
}

export const config = Object.freeze({
  ...result.data,
  CORS_ORIGINS: Object.freeze(result.data.CORS_ORIGINS),
});
