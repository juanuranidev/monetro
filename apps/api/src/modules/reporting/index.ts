import { Module } from '@nestjs/common';
import { CurrenciesModule } from '../currencies/index.js';
import { ReportingController } from './reporting.controller.js';

@Module({ imports: [CurrenciesModule], controllers: [ReportingController] })
export class ReportingModule {}
