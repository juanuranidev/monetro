import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import type { DollarRate } from '@monetro/shared';
import { CurrenciesApi } from './currencies.api.js';
import {
  ExchangeRatesApi,
  type ExchangeRateLookup,
  type LoadRangeResult,
} from './exchange-rates.api.js';
import {
  type ExchangeCasa,
  exchangeCasaSchema,
  isoDateSchema,
  type LoadRangeInput,
  loadRangeSchema,
} from './exchange-rates.schemas.js';

/** Cotización actual (en memoria) e histórico por fecha (tabla exchange_rates). */
@Controller('currencies')
export class CurrenciesController {
  constructor(
    private readonly currencies: CurrenciesApi,
    private readonly exchangeRates: ExchangeRatesApi,
  ) {}

  @Get('dollar')
  dollar(): DollarRate | null {
    return this.currencies.dollarRate();
  }

  /** Cotización de una casa en una fecha. Si la API falla, devuelve la última guardada con `stale: true`. */
  @Get('exchange-rates/:casa/:date')
  lookup(
    @Param('casa', { schema: exchangeCasaSchema }) casa: ExchangeCasa,
    @Param('date', { schema: isoDateSchema }) date: string,
  ): Promise<ExchangeRateLookup> {
    return this.exchangeRates.lookup(casa, date);
  }

  /** Carga en la caché los días del rango que faltan. */
  @Post('exchange-rates/load')
  load(@Body({ schema: loadRangeSchema }) body: LoadRangeInput): Promise<LoadRangeResult> {
    return this.exchangeRates.loadRange(body.casa, body.from, body.to);
  }
}
