import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import type { DollarRate } from '@monetro/shared';
import { env } from '../../config/env.js';
import { parseAmbitoRate } from './dollar-rate.js';

const AMBITO_URL = 'https://mercados.ambito.com/dolarnacion//variacion';
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Cotización del dólar Nación: solo en memoria de cada instancia.
 * Se pide directo al arrancar y una vez por día. No pasa por la cola de pg-boss: un solo worker
 * se la quedaría y el resto de las instancias seguiría sin cotización.
 */
@Injectable()
export class CurrenciesApi implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('DollarRate');
  private rate: DollarRate | null = null;
  private timer: NodeJS.Timeout | undefined;

  onApplicationBootstrap() {
    // Con JOBS_ENABLED=false (tests) no hay red ni refresco automático.
    if (!env.JOBS_ENABLED) return;
    void this.refreshSafely();
    this.timer = setInterval(() => void this.refreshSafely(), DAY_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  dollarRate() {
    return this.rate;
  }

  /** Para los tests, que corren sin red. */
  setDollarRate(rate: DollarRate | null) {
    this.rate = rate;
  }

  async refresh() {
    const res = await fetch(AMBITO_URL, {
      // Sin User-Agent, Ámbito responde 403.
      headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Monetro)', Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`Ámbito respondió ${res.status}`);
    this.rate = parseAmbitoRate(await res.json());
    this.logger.log(`Dólar: ${this.rate.sell}`);
  }

  private async refreshSafely() {
    try {
      await this.refresh();
    } catch (err) {
      // Si falla, se conserva la última cotización buena.
      this.logger.warn(`No se pudo actualizar el dólar: ${(err as Error).message}`);
    }
  }
}
