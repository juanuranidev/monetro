import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  type CreateAccountInput,
  type CreateCreditCardInput,
  createAccountSchema,
  createCreditCardSchema,
  type UpdateAccountInput,
  type UpdateCreditCardInput,
  updateAccountSchema,
  updateCreditCardSchema,
} from '@monetro/shared';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { AccountsApi } from './accounts.api.js';

const idSchema = z.uuid();

@Controller('accounts')
export class AccountsController {
  constructor(private readonly accounts: AccountsApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.accounts.listAccounts(userId);
  }

  @Post()
  create(
    @UserId() userId: string,
    @Body({ schema: createAccountSchema }) body: CreateAccountInput,
  ) {
    return this.accounts.createAccount(userId, body);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateAccountSchema }) body: UpdateAccountInput,
  ) {
    return this.accounts.updateAccount(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.accounts.deleteAccount(userId, id);
  }
}

@Controller('credit-cards')
export class CreditCardsController {
  constructor(private readonly accounts: AccountsApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.accounts.listCards(userId);
  }

  @Post()
  create(
    @UserId() userId: string,
    @Body({ schema: createCreditCardSchema }) body: CreateCreditCardInput,
  ) {
    return this.accounts.createCard(userId, body);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateCreditCardSchema }) body: UpdateCreditCardInput,
  ) {
    return this.accounts.updateCard(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.accounts.deleteCard(userId, id);
  }
}
