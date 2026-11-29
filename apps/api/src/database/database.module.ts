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
  /**
   * Cada instalación se actualiza sola: las migraciones corren al arrancar. El advisory lock
   * evita que dos procesos (dos instancias, o tests en paralelo) migren a la vez.
   */
  async onModuleInit() {
    const client = await pool.connect();
    try {
      await client.query('select pg_advisory_lock(7_270_001)');
      await migrate(db, { migrationsFolder: 'drizzle' });
    } finally {
      await client.query('select pg_advisory_unlock(7_270_001)');
      client.release();
    }
  }

  async onApplicationShutdown() {
    await pool.end();
  }
}

export const InjectDb = () => Inject(DB);
