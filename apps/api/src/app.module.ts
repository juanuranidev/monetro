import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health.controller.js';
import { AccountsModule } from './modules/accounts/index.js';
import { AuthModule } from './modules/auth/index.js';
import { CategoriesModule } from './modules/categories/index.js';
import { ReportingModule } from './modules/reporting/index.js';
import { TransactionsModule } from './modules/transactions/index.js';
import { UsersModule } from './modules/users/index.js';

@Module({
  imports: [
    DatabaseModule,
    UsersModule,
    AuthModule,
    AccountsModule,
    CategoriesModule,
    TransactionsModule,
    ReportingModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
