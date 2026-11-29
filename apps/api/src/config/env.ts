import { existsSync } from 'node:fs';
import { z } from 'zod';

if (existsSync('.env')) process.loadEnvFile('.env');

export const env = z
  .object({
    PORT: z.coerce.number().int().default(3000),
    DATABASE_URL: z.url(),
  })
  .parse(process.env);
