import { Module } from '@nestjs/common';
import { AccountsApi } from './accounts.api.js';
import { AccountsController, CreditCardsController } from './accounts.controller.js';

@Module({
  controllers: [AccountsController, CreditCardsController],
  providers: [AccountsApi],
  exports: [AccountsApi],
})
export class AccountsModule {}
