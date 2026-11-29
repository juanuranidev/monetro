import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type { DollarRate } from '@monetro/shared';
import { InjectJobs, type Jobs } from '../../jobs/jobs.module.js';
import { parseAmbitoRate } from './dollar-rate.js';

const FETCH_RATE = 'fetch-dollar-rate';
const AMBITO_URL = 'https://mercados.ambito.com/dolarnacion//variacion';

/** Cotización del dólar Nación: solo en memoria, se pide al arrancar y una vez por día. */
@Injectable()
export class CurrenciesApi implements OnApplicationBootstrap {
  private readonly logger = new Logger('DollarRate');
  private rate: DollarRate | null = null;

  constructor(@InjectJobs() private readonly jobs: Jobs) {}

  async onApplicationBootstrap() {
    if (!this.jobs.started) return;
    const { boss } = this.jobs;
    await boss.createQueue(FETCH_RATE, { retryLimit: 5, retryDelay: 300, retryBackoff: true });
    await boss.schedule(FETCH_RATE, '0 10 * * *', null, { tz: 'America/Argentina/Buenos_Aires' });
    await boss.work(FETCH_RATE, () => this.refresh());
    await boss.send(FETCH_RATE, null);
  }

  dollarRate() {
    return this.rate;
  }

  /** Para los tests, que corren sin cola ni red. */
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
}
