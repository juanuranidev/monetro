import {
  Global,
  Inject,
  Logger,
  Module,
  type OnApplicationShutdown,
  type OnModuleInit,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import { env } from '../config/env.js';

export const JOBS = Symbol('JOBS');
export const InjectJobs = () => Inject(JOBS);

/**
 * Cola de trabajos sobre el mismo Postgres (esquema `pgboss`). Los módulos registran sus
 * workers en `onApplicationBootstrap`, cuando la cola ya arrancó. Con JOBS_ENABLED=false
 * no arranca, y `boss.started` queda en false.
 */
export class Jobs {
  readonly boss = new PgBoss({ connectionString: env.DATABASE_URL, schema: 'pgboss' });
  started = false;
}

@Global()
@Module({
  providers: [{ provide: JOBS, useValue: new Jobs() }],
  exports: [JOBS],
})
export class JobsModule implements OnModuleInit, OnApplicationShutdown {
  private readonly logger = new Logger('Jobs');

  constructor(@InjectJobs() private readonly jobs: Jobs) {}

  async onModuleInit() {
    if (!env.JOBS_ENABLED) return;
    this.jobs.boss.on('error', (e) => this.logger.error(e));
    await this.jobs.boss.start();
    this.jobs.started = true;
  }

  async onApplicationShutdown() {
    if (this.jobs.started) await this.jobs.boss.stop({ graceful: true });
  }
}
