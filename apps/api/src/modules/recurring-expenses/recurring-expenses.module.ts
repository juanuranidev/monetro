import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { CategoriesModule } from '../categories/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { RecurringExpensesApi } from './recurring-expenses.api.js';
import { RecurringExpensesController } from './recurring-expenses.controller.js';

@Module({
  imports: [AccountsModule, CategoriesModule, TransactionsModule],
  controllers: [RecurringExpensesController],
  providers: [RecurringExpensesApi],
  exports: [RecurringExpensesApi],
})
export class RecurringExpensesModule {}
