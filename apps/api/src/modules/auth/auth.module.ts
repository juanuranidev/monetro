import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { CategoriesModule } from '../categories/index.js';
import { UsersModule } from '../users/index.js';
import { AuthController } from './auth.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AuthService } from './auth.service.js';
import { SessionsRepository } from './infrastructure/sessions.repository.js';

@Module({
  imports: [UsersModule, CategoriesModule, ThrottlerModule.forRoot([{ limit: 100, ttl: 60_000 }])],
  controllers: [AuthController],
  providers: [
    AuthService,
    SessionsRepository,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AuthModule {}
