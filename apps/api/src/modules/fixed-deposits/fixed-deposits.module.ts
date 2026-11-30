import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { BanksModule } from '../banks/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { FixedDepositsApi } from './fixed-deposits.api.js';
import { FixedDepositsController } from './fixed-deposits.controller.js';

@Module({
  imports: [AccountsModule, TransactionsModule, BanksModule],
  controllers: [FixedDepositsController],
  providers: [FixedDepositsApi],
  exports: [FixedDepositsApi],
})
export class FixedDepositsModule {}
