import { Controller, Get } from '@nestjs/common';
import type { DollarRate } from '@monetro/shared';
import { CurrenciesApi } from './currencies.api.js';

/** Solo lectura: la cotización que se guarda en memoria. */
@Controller('currencies')
export class CurrenciesController {
  constructor(private readonly currencies: CurrenciesApi) {}

  @Get('dollar')
  dollar(): DollarRate | null {
    return this.currencies.dollarRate();
  }
}
