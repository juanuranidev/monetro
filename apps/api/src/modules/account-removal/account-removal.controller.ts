import { Controller, Delete, Get, HttpCode, Param } from '@nestjs/common';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { AccountRemovalService } from './account-removal.service.js';

const idSchema = z.uuid();

@Controller('accounts')
export class AccountRemovalController {
  constructor(private readonly removal: AccountRemovalService) {}

  @Get(':id/removal-preview')
  preview(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.removal.preview(userId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.removal.remove(userId, id);
  }
}
