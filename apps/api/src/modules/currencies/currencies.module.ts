import { Module } from '@nestjs/common';
import { CurrenciesApi } from './currencies.api.js';
import { CurrenciesController } from './currencies.controller.js';
import { ExchangeRatesApi } from './exchange-rates.api.js';

@Module({
  controllers: [CurrenciesController],
  providers: [CurrenciesApi, ExchangeRatesApi],
  exports: [CurrenciesApi, ExchangeRatesApi],
})
export class CurrenciesModule {}
