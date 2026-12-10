import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { env } from '../../config/env.js';
import { type IpcSeries, parseIpcResponse } from './inflation.js';
import { IPC_SNAPSHOT } from './snapshot.js';

const IPC_URL = 'https://api.argentinadatos.com/v1/finanzas/indices/inflacion';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * IPC mensual del INDEC, solo en memoria como el dólar: arranca con un snapshot y se actualiza al
 * arrancar y una vez por día. Si la fuente falla, se queda con lo último que tiene.
 */
@Injectable()
export class InflationApi implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('Inflation');
  private series: IpcSeries = { ...IPC_SNAPSHOT };
  private timer: NodeJS.Timeout | undefined;

  onApplicationBootstrap() {
    if (!env.JOBS_ENABLED) return;
    void this.refreshSafely();
    this.timer = setInterval(() => void this.refreshSafely(), DAY_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  ipc() {
    return this.series;
  }

  /** Para los tests, que corren sin red. */
  setIpc(series: IpcSeries) {
    this.series = series;
  }

  async refresh() {
    const res = await fetch(IPC_URL, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`La fuente de IPC respondió ${res.status}`);
    this.series = { ...this.series, ...parseIpcResponse(await res.json()) };
  }

  private async refreshSafely() {
    try {
      await this.refresh();
    } catch (err) {
      this.logger.warn(`No se pudo actualizar el IPC: ${(err as Error).message}`);
    }
  }
}
