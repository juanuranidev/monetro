export { MailIngestionApi } from './mail-ingestion.api.js';
import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { BanksModule } from '../banks/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { UsersModule } from '../users/index.js';
import { MailIngestionApi } from './mail-ingestion.api.js';
import { MailIngestionController } from './mail-ingestion.controller.js';
import { MailIngestionService } from './mail-ingestion.service.js';
import { BANK_PARSERS } from './parsers/bank-parser.js';
import { bankParsers } from './parsers/index.js';

@Module({
  imports: [AccountsModule, BanksModule, TransactionsModule, UsersModule],
  controllers: [MailIngestionController],
  providers: [
    MailIngestionService,
    MailIngestionApi,
    { provide: BANK_PARSERS, useValue: bankParsers },
  ],
  exports: [MailIngestionApi],
})
export class MailIngestionModule {}
