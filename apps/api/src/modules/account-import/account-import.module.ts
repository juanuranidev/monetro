import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { BanksModule } from '../banks/index.js';
import { FixedDepositsModule } from '../fixed-deposits/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { AccountImportApi } from './account-import.api.js';
import { AccountMovementsImportApi } from './account-movements-import.api.js';
import { AccountImportController } from './account-import.controller.js';

@Module({
  imports: [AccountsModule, BanksModule, FixedDepositsModule, TransactionsModule],
  controllers: [AccountImportController],
  providers: [AccountImportApi, AccountMovementsImportApi],
})
export class AccountImportModule {}
