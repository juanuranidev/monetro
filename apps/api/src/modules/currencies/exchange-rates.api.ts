import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnApplicationShutdown,
} from '@nestjs/common';
import { and, desc, eq, lte } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import { todayInBuenosAires } from '@monetro/shared';
import { v7 as uuidv7 } from 'uuid';
import { env } from '../../config/env.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { exchangeRates } from './infrastructure/exchange-rates.schema.js';
import type { ExchangeCasa } from './exchange-rates.schemas.js';

const API = 'https://api.argentinadatos.com/v1/cotizaciones/dolares';
const DAY_MS = 24 * 60 * 60 * 1000;
/** Casas que se traen solas cada día. El resto se pide bajo demanda o por carga de rango. */
const AUTO_CASAS: ExchangeCasa[] = ['oficial', 'blue'];

export interface ExchangeRateView {
  casa: string;
  /** Fecha del dato (puede ser anterior a la pedida si esa fecha no tiene cotización). */
  date: string;
  buy: string;
  sell: string;
}

export interface ExchangeRateLookup {
  requestedDate: string;
  rate: ExchangeRateView | null;
  /** True si no se pudo consultar la API y el dato es el último guardado anterior a la fecha. */
  stale: boolean;
}

export interface LoadRangeResult {
  days: number;
  alreadyStored: number;
  fetched: number;
  /** Días sin cotización publicada en la API (o que fallaron al consultarse). */
  unavailable: number;
}

/**
 * Histórico del dólar por fecha (ArgentinaDatos). La tabla `exchange_rates` es la fuente de
 * verdad y la caché: nunca se vuelve a pedir un día que ya está guardado.
 */
@Injectable()
export class ExchangeRatesApi implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger('ExchangeRates');
  private timer: NodeJS.Timeout | undefined;

  constructor(@InjectDb() private readonly db: Db) {}

  onApplicationBootstrap() {
    // Con JOBS_ENABLED=false (tests) no hay red ni refresco automático.
    if (!env.JOBS_ENABLED) return;
    void this.refreshTodaySafely();
    this.timer = setInterval(() => void this.refreshTodaySafely(), DAY_MS);
    this.timer.unref();
  }

  onApplicationShutdown() {
    clearInterval(this.timer);
  }

  /** Cotización de una casa para una fecha: de la caché si está, si no de la API. */
  async lookup(casa: ExchangeCasa, date: string): Promise<ExchangeRateLookup> {
    try {
      const rate = await this.fetchAndStore(casa, date);
      return { requestedDate: date, rate, stale: false };
    } catch (err) {
      this.logger.warn(`No se pudo consultar ${casa} ${date}: ${(err as Error).message}`);
      const last = await this.lastBefore(casa, date);
      return { requestedDate: date, rate: last, stale: true };
    }
  }

  /**
   * Venta del dólar de cada fecha: la del día, o la última publicada antes si ese día no tiene
   * (fin de semana, feriado, o todavía no publicada). `date` dice de qué día es el dato. Null si
   * no hay ninguna cotización. Usa la caché y pide a la API solo lo que falta.
   */
  async sellRates(
    casa: ExchangeCasa,
    dates: string[],
  ): Promise<Map<string, { sell: string; date: string } | null>> {
    const unique = [...new Set(dates)];
    const out = new Map<string, { sell: string; date: string } | null>();
    for (let i = 0; i < unique.length; i += 5) {
      const chunk = unique.slice(i, i + 5);
      const results = await Promise.all(chunk.map((d) => this.lookup(casa, d)));
      for (const [j, d] of chunk.entries()) {
        const r = results[j]?.rate ?? (await this.lastBefore(casa, d));
        out.set(d, r ? { sell: r.sell, date: r.date } : null);
      }
    }
    return out;
  }

  /** Carga en la caché los días del rango que todavía no están guardados. */
  async loadRange(casa: ExchangeCasa, from: string, to: string): Promise<LoadRangeResult> {
    const dates = listDates(from, to);
    const existing = await this.db
      .select({ date: exchangeRates.date })
      .from(exchangeRates)
      .where(and(eq(exchangeRates.casa, casa), lte(exchangeRates.date, to)));
    const have = new Set(existing.map((r) => r.date));
    const missing = dates.filter((d) => !have.has(d));

    let fetched = 0;
    let unavailable = 0;
    // De a 5 en paralelo: la API no tiene límite documentado y no conviene saturarla.
    for (let i = 0; i < missing.length; i += 5) {
      const results = await Promise.all(
        missing.slice(i, i + 5).map((d) => this.fetchAndStore(casa, d).catch(() => null)),
      );
      for (const r of results) {
        if (r) fetched++;
        else unavailable++;
      }
    }
    return {
      days: dates.length,
      alreadyStored: dates.length - missing.length,
      fetched,
      unavailable,
    };
  }

  private async refreshTodaySafely() {
    const today = todayInBuenosAires();
    for (const casa of AUTO_CASAS) {
      try {
        await this.fetchAndStore(casa, today);
      } catch (err) {
        // Si falla, queda el último guardado.
        this.logger.warn(`No se pudo traer ${casa} de hoy: ${(err as Error).message}`);
      }
    }
  }

  private async stored(casa: string, date: string): Promise<ExchangeRateView | null> {
    const [row] = await this.db
      .select()
      .from(exchangeRates)
      .where(and(eq(exchangeRates.casa, casa), eq(exchangeRates.date, date)))
      .limit(1);
    return row ? toView(row) : null;
  }

  private async lastBefore(casa: string, date: string): Promise<ExchangeRateView | null> {
    const [row] = await this.db
      .select()
      .from(exchangeRates)
      .where(and(eq(exchangeRates.casa, casa), lte(exchangeRates.date, date)))
      .orderBy(desc(exchangeRates.date))
      .limit(1);
    return row ? toView(row) : null;
  }

  /** Caché primero. null si la API no tiene cotización para esa fecha (404). Lanza si la API falla. */
  private async fetchAndStore(casa: string, date: string): Promise<ExchangeRateView | null> {
    const cached = await this.stored(casa, date);
    if (cached) return cached;

    const [y, m, d] = date.split('-');
    const res = await fetch(`${API}/${casa}/${y}/${m}/${d}`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`ArgentinaDatos respondió ${res.status}`);

    const body = (await res.json()) as { fecha?: unknown; compra?: unknown; venta?: unknown };
    const buy = amount(body.compra);
    const sell = amount(body.venta);
    const fecha = typeof body.fecha === 'string' ? body.fecha : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error(`Fecha inválida: ${fecha}`);

    await this.db
      .insert(exchangeRates)
      .values({ id: uuidv7(), date: fecha, casa, buy, sell })
      .onConflictDoNothing({ target: [exchangeRates.date, exchangeRates.casa] });
    return { casa, date: fecha, buy, sell };
  }
}

function amount(v: unknown): string {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n) || n <= 0) throw new Error(`Cotización inválida: ${String(v)}`);
  // Se guarda como numeric(20,4): el string sale de decimal.js, sin floats.
  return new Decimal(String(n)).toDecimalPlaces(4).toFixed(4);
}

function toView(row: { casa: string; date: string; buy: string; sell: string }): ExchangeRateView {
  return { casa: row.casa, date: row.date, buy: row.buy, sell: row.sell };
}

/** Todas las fechas de from a to (incluidas), en AAAA-MM-DD. */
function listDates(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += DAY_MS) {
    out.push(new Date(t).toISOString().slice(0, 10));
  }
  return out;
}
