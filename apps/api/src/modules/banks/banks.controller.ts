import { Body, Controller, Get, Post } from '@nestjs/common';
import { type CreateBankInput, createBankSchema } from '@monetro/shared';
import { UserId } from '../../common/user-id.decorator.js';
import { BanksApi } from './banks.api.js';

@Controller('banks')
export class BanksController {
  constructor(private readonly banks: BanksApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.banks.list(userId);
  }

  @Post()
  create(@UserId() userId: string, @Body({ schema: createBankSchema }) body: CreateBankInput) {
    return this.banks.create(userId, body);
  }
}
