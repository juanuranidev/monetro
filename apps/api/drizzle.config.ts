import { defineConfig } from 'drizzle-kit';
import { env } from './src/config/env.js';

export default defineConfig({
  dialect: 'postgresql',
  casing: 'snake_case',
  schema: './src/modules/*/infrastructure/*.schema.ts',
  out: './drizzle',
  dbCredentials: { url: env.DATABASE_URL },
});
