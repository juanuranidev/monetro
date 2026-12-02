import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { CardStatementsApi } from './card-statements.api.js';
import { CardStatementsController } from './card-statements.controller.js';

@Module({
  imports: [AccountsModule, TransactionsModule],
  controllers: [CardStatementsController],
  providers: [CardStatementsApi],
})
export class CardStatementsModule {}
