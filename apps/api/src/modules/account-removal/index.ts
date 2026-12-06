import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { MailIngestionModule } from '../mail-ingestion/index.js';
import { FixedDepositsModule } from '../fixed-deposits/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { MercadoPagoModule } from '../mercadopago/index.js';
import { AccountRemovalController } from './account-removal.controller.js';
import { AccountRemovalService } from './account-removal.service.js';

@Module({
  imports: [
    AccountsModule,
    MailIngestionModule,
    MercadoPagoModule,
    TransactionsModule,
    FixedDepositsModule,
  ],
  controllers: [AccountRemovalController],
  providers: [AccountRemovalService],
})
export class AccountRemovalModule {}
