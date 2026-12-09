import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  type CreateRecurringExpenseInput,
  createRecurringExpenseSchema,
  type LinkRecurringPaymentInput,
  linkRecurringPaymentSchema,
  type RegisterRecurringPaymentInput,
  registerRecurringPaymentSchema,
  type RecurringOccurrencesQuery,
  recurringOccurrencesQuerySchema,
  type UpdateRecurringExpenseInput,
  updateRecurringExpenseSchema,
} from '@monetro/shared';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { RecurringExpensesApi } from './recurring-expenses.api.js';

const idSchema = z.uuid();

@Controller('recurring-expenses')
export class RecurringExpensesController {
  constructor(private readonly recurring: RecurringExpensesApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.recurring.list(userId);
  }

  /** Gastos que se vienen repitiendo y todavía no son recurrentes. */
  @Get('candidates')
  candidates(@UserId() userId: string) {
    return this.recurring.candidates(userId);
  }

  /** Lo que toca pagar en el mes pedido, con su fecha y estado. */
  @Get('occurrences')
  occurrences(
    @UserId() userId: string,
    @Query({ schema: recurringOccurrencesQuerySchema }) query: RecurringOccurrencesQuery,
  ) {
    return this.recurring.occurrences(userId, query.period);
  }

  /** Registra el pago: crea el movimiento con la cuenta, tarjeta y categoría del gasto fijo. */
  @Post('occurrences/:id/payment')
  registerPayment(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: registerRecurringPaymentSchema }) body: RegisterRecurringPaymentInput,
  ) {
    return this.recurring.registerPayment(userId, id, body);
  }

  /** Cuántos vencimientos de este gasto (del mes actual en adelante) siguen sin pagar. */
  @Get(':id/future-count')
  futureCount(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.recurring.pendingFutureCount(userId, id);
  }

  /** Sugerencias de movimientos del mes que podrían ser el pago. */
  @Get('occurrences/:id/suggestions')
  suggestions(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.recurring.suggestions(userId, id);
  }

  /** Vincula un movimiento que ya existe como pago. */
  @Post('occurrences/:id/link')
  link(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: linkRecurringPaymentSchema }) body: LinkRecurringPaymentInput,
  ) {
    return this.recurring.link(userId, id, body);
  }

  /** Quita el pago: la ocurrencia vuelve a pendiente. El movimiento no se borra. */
  @Post('occurrences/:id/unlink')
  unlink(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.recurring.unlink(userId, id);
  }

  @Post()
  create(
    @UserId() userId: string,
    @Body({ schema: createRecurringExpenseSchema }) body: CreateRecurringExpenseInput,
  ) {
    return this.recurring.create(userId, body);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateRecurringExpenseSchema }) body: UpdateRecurringExpenseInput,
  ) {
    return this.recurring.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.recurring.remove(userId, id);
  }
}
