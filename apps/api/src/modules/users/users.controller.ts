import { Body, Controller, Get, Patch, Put } from '@nestjs/common';
import {
  type DashboardLayout,
  dashboardLayoutSchema,
  type UserSettings,
  userSettingsSchema,
} from '@monetro/shared';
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

  @Get('me/dashboard')
  dashboard(@UserId() userId: string) {
    return this.users.getDashboardLayout(userId);
  }

  @Put('me/dashboard')
  updateDashboard(
    @UserId() userId: string,
    @Body({ schema: dashboardLayoutSchema }) body: DashboardLayout,
  ) {
    return this.users.updateDashboardLayout(userId, body);
  }
}
