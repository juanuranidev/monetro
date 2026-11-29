import { Global, Inject, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { env } from '../config/env.js';

export const DB = Symbol('DB');
export type Db = NodePgDatabase;

const pool = new Pool({ connectionString: env.DATABASE_URL });

@Global()
@Module({
  providers: [{ provide: DB, useValue: drizzle(pool) }],
  exports: [DB],
})
export class DatabaseModule implements OnApplicationShutdown {
  async onApplicationShutdown() {
    await pool.end();
  }
}

export const InjectDb = () => Inject(DB);
