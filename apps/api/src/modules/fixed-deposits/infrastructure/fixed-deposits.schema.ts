import { CURRENCIES } from '@monetro/shared';
import {
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp({ withTimezone: true }),
};

export const fixedDeposits = pgTable(
  'fixed_deposits',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    /** Cuenta bancaria de origen (sin FK: la tabla es de este módulo). */
    accountId: uuid().notNull(),
    currency: text({ enum: CURRENCIES }).notNull(),
    label: text(),
    principal: numeric({ precision: 20, scale: 4 }).notNull(),
    tna: numeric({ precision: 10, scale: 4 }).notNull(),
    startDate: date({ mode: 'string' }).notNull(),
    maturityDate: date({ mode: 'string' }).notNull(),
    /** Cuenta, fechas, capital y TNA: evita cargar dos veces el mismo plazo fijo. */
    fingerprint: text().notNull(),
    outflowTransactionId: uuid().notNull(),
    /** Capital que vuelve a la cuenta: fuera de estadísticas. */
    inflowTransactionId: uuid(),
    /** Ganancia cobrada: cuenta en estadísticas. Null si el cobro fue sin ganancia. */
    earningsTransactionId: uuid(),
    settledAmount: numeric({ precision: 20, scale: 4 }),
    settledAt: date({ mode: 'string' }),
    ...timestamps,
  },
  (t) => [
    index('fixed_deposits_user_id_idx').on(t.userId),
    uniqueIndex('fixed_deposits_user_fingerprint_uidx')
      .on(t.userId, t.fingerprint)
      .where(sql`${t.deletedAt} is null`),
  ],
);
