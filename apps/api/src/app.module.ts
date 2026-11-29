import { Module } from '@nestjs/common';
import { DatabaseModule } from './database/database.module.js';
import { HealthController } from './health.controller.js';
import { AuthModule } from './modules/auth/index.js';
import { UsersModule } from './modules/users/index.js';

@Module({
  imports: [DatabaseModule, UsersModule, AuthModule],
  controllers: [HealthController],
})
export class AppModule {}
