import { Module } from '@nestjs/common';
import { UsersRepository } from './infrastructure/users.repository.js';
import { UsersApi } from './users.api.js';
import { UsersController } from './users.controller.js';

@Module({
  controllers: [UsersController],
  providers: [UsersRepository, UsersApi],
  exports: [UsersApi],
})
export class UsersModule {}
