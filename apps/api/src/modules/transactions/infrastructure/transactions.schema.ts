import {
  type AppliedRule,
  CURRENCIES,
  TRANSACTION_SOURCES,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
} from '@monetro/shared';
import {
  boolean,
  index,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

// Sin FK a cuentas, tarjetas ni categorías: esas tablas son de otros módulos.
export const transactions = pgTable(
  'transactions',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    type: text({ enum: TRANSACTION_TYPES }).notNull(),
    amount: numeric({ precision: 20, scale: 4 }).notNull(),
    currency: text({ enum: CURRENCIES }).notNull(),
    description: text().notNull(),
    occurredAt: timestamp({ withTimezone: true }).notNull(),
    accountId: uuid().notNull(),
    creditCardId: uuid(),
    categoryId: uuid(),
    status: text({ enum: TRANSACTION_STATUSES }).notNull(),
    source: text({ enum: TRANSACTION_SOURCES }).notNull(),
    excludeFromStats: boolean().notNull().default(false),
    /** Une las dos patas de una transferencia entre cuentas propias (ambas comparten el id). */
    transferLinkId: uuid(),
    /** Reglas que se aplicaron al movimiento (al crearlo, importarlo o aplicar una regla). */
    appliedRules: jsonb().$type<AppliedRule[]>().notNull().default([]),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    index('transactions_user_occurred_idx').on(t.userId, t.occurredAt),
    index('transactions_account_idx').on(t.accountId),
  ],
);

/** Pares que el usuario descartó como sugerencia de transferencia: no se vuelven a proponer. */
export const transferMatchDismissals = pgTable(
  'transfer_match_dismissals',
  {
    userId: uuid().notNull(),
    incomeId: uuid().notNull(),
    expenseId: uuid().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.incomeId, t.expenseId] })],
);
