import { Module } from '@nestjs/common';
import { CurrenciesApi } from './currencies.api.js';

@Module({ providers: [CurrenciesApi], exports: [CurrenciesApi] })
export class CurrenciesModule {}
