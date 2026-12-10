import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health.controller.js';
import { JobsModule } from './jobs/jobs.module.js';
import { AccountsModule } from './modules/accounts/index.js';
import { BanksModule } from './modules/banks/index.js';
import { AuthModule } from './modules/auth/index.js';
import { CardStatementsModule } from './modules/card-statements/index.js';
import { AccountImportModule } from './modules/account-import/account-import.module.js';
import { CategoriesModule } from './modules/categories/index.js';
import { FixedDepositsModule } from './modules/fixed-deposits/index.js';
import { RecurringExpensesModule } from './modules/recurring-expenses/index.js';
import { CurrenciesModule } from './modules/currencies/index.js';
import { AccountRemovalModule } from './modules/account-removal/index.js';
import { InflationModule } from './modules/inflation/index.js';
import { MailIngestionModule } from './modules/mail-ingestion/index.js';
import { MercadoPagoModule } from './modules/mercadopago/index.js';
import { ReportingModule } from './modules/reporting/index.js';
import { RulesModule } from './modules/rules/index.js';
import { TransactionsModule } from './modules/transactions/index.js';
import { ToolsModule } from './modules/tools/index.js';
import { UsersModule } from './modules/users/index.js';

@Module({
  imports: [
    DatabaseModule,
    JobsModule,
    UsersModule,
    AuthModule,
    BanksModule,
    AccountsModule,
    CategoriesModule,
    CurrenciesModule,
    InflationModule,
    RulesModule,
    TransactionsModule,
    CardStatementsModule,
    AccountImportModule,
    FixedDepositsModule,
    RecurringExpensesModule,
    ReportingModule,
    MailIngestionModule,
    MercadoPagoModule,
    AccountRemovalModule,
    ToolsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
