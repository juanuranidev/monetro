import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type AdjustBalanceInput,
  adjustBalanceSchema,
  type ConfirmPendingInput,
  confirmPendingSchema,
  type SetCategoryInput,
  setCategorySchema,
  type SetStatsInput,
  setStatsSchema,
  type DismissTransferSuggestionInput,
  dismissTransferSuggestionSchema,
  type CreateTransactionInput,
  createTransactionSchema,
  type ListTransactionsQuery,
  listTransactionsQuerySchema,
  type UpdateTransactionInput,
  updateTransactionSchema,
} from '@monetro/shared';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { TransactionsApi } from './transactions.api.js';

const idSchema = z.uuid();
const linkTransferSchema = z.object({ otherId: z.uuid() });

@Controller('transactions')
export class TransactionsController {
  constructor(private readonly transactions: TransactionsApi) {}

  @Get()
  list(
    @UserId() userId: string,
    @Query({ schema: listTransactionsQuerySchema }) query: ListTransactionsQuery,
  ) {
    return this.transactions.list(userId, query);
  }

  @Post()
  create(
    @UserId() userId: string,
    @Body({ schema: createTransactionSchema }) body: CreateTransactionInput,
  ) {
    return this.transactions.create(userId, body);
  }

  @Get('transfer-suggestions')
  transferSuggestions(@UserId() userId: string) {
    return this.transactions.listTransferSuggestions(userId);
  }

  @Post('transfer-suggestions/link-clear')
  linkClearTransferSuggestions(@UserId() userId: string) {
    return this.transactions.linkClearTransferSuggestions(userId);
  }

  @Post('transfer-suggestions/dismiss')
  @HttpCode(204)
  dismissTransferSuggestion(
    @UserId() userId: string,
    @Body({ schema: dismissTransferSuggestionSchema }) body: DismissTransferSuggestionInput,
  ) {
    return this.transactions.dismissTransferSuggestion(userId, body.incomeId, body.expenseId);
  }

  @Post('adjust-balance/:accountId')
  @HttpCode(200)
  adjustBalance(
    @UserId() userId: string,
    @Param('accountId', { schema: idSchema }) accountId: string,
    @Body({ schema: adjustBalanceSchema }) body: AdjustBalanceInput,
  ) {
    return this.transactions.adjustBalance(userId, accountId, body);
  }

  @Post('apply-rule/:ruleId')
  @HttpCode(200)
  applyRule(@UserId() userId: string, @Param('ruleId', { schema: idSchema }) ruleId: string) {
    return this.transactions.applyRule(userId, ruleId);
  }

  @Post('confirm-pending')
  @HttpCode(200)
  confirmPending(
    @UserId() userId: string,
    @Body({ schema: confirmPendingSchema }) body: ConfirmPendingInput,
  ) {
    return this.transactions.confirmPending(userId, body.ids);
  }

  @Post('set-category')
  @HttpCode(200)
  setCategory(
    @UserId() userId: string,
    @Body({ schema: setCategorySchema }) body: SetCategoryInput,
  ) {
    return this.transactions.setCategory(userId, body.ids, body.categoryId);
  }

  @Post('set-stats')
  @HttpCode(200)
  setStats(@UserId() userId: string, @Body({ schema: setStatsSchema }) body: SetStatsInput) {
    return this.transactions.setExcludeFromStats(userId, body.ids, body.excludeFromStats);
  }

  @Get(':id/details')
  details(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.transactions.details(userId, id);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateTransactionSchema }) body: UpdateTransactionInput,
  ) {
    return this.transactions.update(userId, id, body);
  }

  @Post(':id/transfer-link')
  linkTransfer(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: linkTransferSchema }) body: { otherId: string },
  ) {
    return this.transactions.linkTransfer(userId, id, body.otherId);
  }

  @Delete(':id/transfer-link')
  @HttpCode(204)
  unlinkTransfer(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.transactions.unlinkTransfer(userId, id);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.transactions.remove(userId, id);
  }
}
