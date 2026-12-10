import { Module } from '@nestjs/common';
import { CurrenciesModule } from '../currencies/index.js';
import { InflationModule } from '../inflation/index.js';
import { FixedDepositsModule } from '../fixed-deposits/index.js';
import { ReportingController } from './reporting.controller.js';

@Module({
  imports: [CurrenciesModule, FixedDepositsModule, InflationModule],
  controllers: [ReportingController],
})
export class ReportingModule {}
