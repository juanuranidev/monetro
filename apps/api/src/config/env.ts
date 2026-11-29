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
    // Clave para cifrar las contraseñas de aplicación de mail (32 bytes en hex).
    ENCRYPTION_KEY: z.string().regex(/^[0-9a-f]{64}$/i, 'ENCRYPTION_KEY: 64 caracteres hex'),
    // En false no arranca la cola de trabajos (tests, o una instancia solo web).
    JOBS_ENABLED: z.stringbool().default(true),
    // Carpeta con la web compilada (index.html). Si está, la API la sirve en el mismo origen.
    WEB_DIR: z.string().optional(),
  })
  .parse(process.env);
