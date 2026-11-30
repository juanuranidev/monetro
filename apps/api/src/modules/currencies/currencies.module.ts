import { Module } from '@nestjs/common';
import { CurrenciesApi } from './currencies.api.js';
import { CurrenciesController } from './currencies.controller.js';

@Module({
  controllers: [CurrenciesController],
  providers: [CurrenciesApi],
  exports: [CurrenciesApi],
})
export class CurrenciesModule {}
