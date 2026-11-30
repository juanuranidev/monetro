import { Module } from '@nestjs/common';
import { BanksModule } from '../banks/index.js';
import { AccountsApi } from './accounts.api.js';
import { AccountsController, CreditCardsController } from './accounts.controller.js';

@Module({
  imports: [BanksModule],
  controllers: [AccountsController, CreditCardsController],
  providers: [AccountsApi],
  exports: [AccountsApi],
})
export class AccountsModule {}
