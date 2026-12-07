import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { CategoriesModule } from '../categories/index.js';
import { CurrenciesModule } from '../currencies/index.js';
import { RulesModule } from '../rules/index.js';
import { UsersModule } from '../users/index.js';
import { TransactionsRepository } from './infrastructure/transactions.repository.js';
import { TransactionsApi } from './transactions.api.js';
import { TransactionsController } from './transactions.controller.js';

@Module({
  imports: [AccountsModule, CategoriesModule, RulesModule, CurrenciesModule, UsersModule],
  controllers: [TransactionsController],
  providers: [TransactionsRepository, TransactionsApi],
  exports: [TransactionsApi],
})
export class TransactionsModule {}
