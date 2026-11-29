import { Controller, Get } from '@nestjs/common';
import { UserId } from '../../common/user-id.decorator.js';
import { UsersApi } from './users.api.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersApi) {}

  @Get('me')
  me(@UserId() userId: string) {
    return this.users.getProfile(userId);
  }
}
