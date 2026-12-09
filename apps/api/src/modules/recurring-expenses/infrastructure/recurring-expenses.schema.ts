import { CURRENCIES, type RecurringInterval } from '@monetro/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

// Sin FK a cuentas, categorías ni movimientos: esas tablas son de otros módulos.
export const recurringExpenses = pgTable(
  'recurring_expenses',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    name: text().notNull(),
    amount: numeric({ precision: 20, scale: 4 }).notNull(),
    currency: text({ enum: CURRENCIES }).notNull(),
    accountId: uuid().notNull(),
    creditCardId: uuid(),
    categoryId: uuid(),
    intervalMonths: integer().$type<RecurringInterval>().notNull().default(1),
    dayOfMonth: integer().notNull(),
    /** "AAAA-MM". */
    startPeriod: text().notNull(),
    /** "AAAA-MM", inclusive. Null = sin vigencia. */
    endPeriod: text(),
    /** Texto que suele aparecer en la descripción del movimiento. */
    matchHint: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('recurring_expenses_user_id_idx').on(t.userId)],
);

/**
 * Una ocurrencia por gasto y mes. El monto previsto se congela al generarla: cambiar el gasto
 * después no mueve los meses ya generados.
 */
export const recurringOccurrences = pgTable(
  'recurring_occurrences',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    recurringExpenseId: uuid()
      .notNull()
      .references(() => recurringExpenses.id),
    period: text().notNull(),
    dueDate: text().notNull(),
    expectedAmount: numeric({ precision: 20, scale: 4 }).notNull(),
    currency: text({ enum: CURRENCIES }).notNull(),
    /** Movimiento que pagó esta ocurrencia (sin FK: la tabla es de transactions). */
    transactionId: uuid(),
    /**
     * El movimiento lo creó el pago de esta ocurrencia (no era uno que ya existía y se vinculó).
     * Al quitar el pago solo ese caso borra el movimiento; si se vinculó, solo se desvincula.
     */
    paymentCreatedTransaction: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('recurring_occurrences_expense_period_uidx').on(t.recurringExpenseId, t.period),
    index('recurring_occurrences_user_period_idx').on(t.userId, t.period),
    // Un movimiento paga, como mucho, una ocurrencia.
    uniqueIndex('recurring_occurrences_transaction_uidx')
      .on(t.transactionId)
      .where(sql`${t.transactionId} is not null`),
  ],
);
