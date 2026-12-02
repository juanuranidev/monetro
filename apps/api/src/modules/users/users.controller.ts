import { Body, Controller, Delete, Get, Patch, Post, Put } from '@nestjs/common';
import {
  type DashboardLayout,
  dashboardLayoutSchema,
  type MarkTutorialsSeenInput,
  markTutorialsSeenSchema,
  type UpdateProfileInput,
  type UpdateUserSettingsInput,
  updateProfileSchema,
  updateUserSettingsSchema,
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

  @Patch('me')
  updateProfile(
    @UserId() userId: string,
    @Body({ schema: updateProfileSchema }) body: UpdateProfileInput,
  ) {
    return this.users.updateProfile(userId, body);
  }

  @Get('me/settings')
  settings(@UserId() userId: string) {
    return this.users.getSettings(userId);
  }

  @Patch('me/settings')
  updateSettings(
    @UserId() userId: string,
    @Body({ schema: updateUserSettingsSchema }) body: UpdateUserSettingsInput,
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

  @Get('me/tutorials')
  tutorials(@UserId() userId: string) {
    return this.users.getTutorials(userId);
  }

  @Post('me/tutorials/seen')
  markTutorialsSeen(
    @UserId() userId: string,
    @Body({ schema: markTutorialsSeenSchema }) body: MarkTutorialsSeenInput,
  ) {
    return this.users.markTutorialsSeen(userId, body);
  }

  @Delete('me/tutorials')
  resetTutorials(@UserId() userId: string) {
    return this.users.resetTutorials(userId);
  }
}
