import { Body, Controller, Get, Patch } from '@nestjs/common';
import { type UserSettings, userSettingsSchema } from '@monetro/shared';
import { UserId } from '../../common/user-id.decorator.js';
import { UsersApi } from './users.api.js';

@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersApi) {}

  @Get('me')
  me(@UserId() userId: string) {
    return this.users.getProfile(userId);
  }

  @Get('me/settings')
  settings(@UserId() userId: string) {
    return this.users.getSettings(userId);
  }

  @Patch('me/settings')
  updateSettings(
    @UserId() userId: string,
    @Body({ schema: userSettingsSchema }) body: UserSettings,
  ) {
    return this.users.updateSettings(userId, body);
  }
}
