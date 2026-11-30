import { Module } from '@nestjs/common';
import { CurrenciesModule } from '../currencies/index.js';
import { FixedDepositsModule } from '../fixed-deposits/index.js';
import { ReportingController } from './reporting.controller.js';

@Module({
  imports: [CurrenciesModule, FixedDepositsModule],
  controllers: [ReportingController],
})
export class ReportingModule {}
