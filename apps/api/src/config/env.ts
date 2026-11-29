import { existsSync } from 'node:fs';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

export const env = z
  .object({
    PORT: z.coerce.number().int().default(3000),
    DATABASE_URL: z.url(),
    JWT_SECRET: z.string().min(32),
    // Solo en false si se sirve por http plano (por ejemplo, una IP de la red local).
    COOKIE_SECURE: z.stringbool().default(true),
  })
  .parse(process.env);
