import {
  Global,
  Inject,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { env } from '../config/env.js';

export const DB = Symbol('DB');
export type Db = NodePgDatabase;

const pool = new Pool({ connectionString: env.DATABASE_URL });
const db = drizzle(pool, { casing: 'snake_case' });

@Global()
@Module({
  providers: [{ provide: DB, useValue: db }],
  exports: [DB],
})
export class DatabaseModule implements OnModuleInit, OnApplicationShutdown {
  /** Cada instalación se actualiza sola: las migraciones corren al arrancar. */
  async onModuleInit() {
    await migrate(db, { migrationsFolder: 'drizzle' });
  }

  async onApplicationShutdown() {
    await pool.end();
  }
}

export const InjectDb = () => Inject(DB);
