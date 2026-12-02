import { CARD_BRANDS, CARD_LEVELS, CURRENCIES } from '@monetro/shared';
import { boolean, index, integer, numeric, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

const timestamps = {
  createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp({ withTimezone: true }),
};

export const accounts = pgTable(
  'accounts',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    name: text().notNull(),
    /** Apodo opcional, se muestra debajo del nombre. */
    alias: text(),
    emoji: text().notNull().default('🏦'),
    currency: text({ enum: CURRENCIES }).notNull(),
    initialBalance: numeric({ precision: 20, scale: 4 }).notNull().default('0'),
    excludeFromStats: boolean().notNull().default(false),
    cbu: text(),
    /** Banco del catálogo o propio (sin FK: la tabla es de bancos). */
    bankId: uuid(),
    ...timestamps,
  },
  (t) => [
    index('accounts_user_id_idx').on(t.userId),
    // Un CBU identifica una sola cuenta vigente por usuario.
    uniqueIndex('accounts_user_cbu_uidx')
      .on(t.userId, t.cbu)
      .where(sql`${t.cbu} is not null and ${t.deletedAt} is null`),
  ],
);

export const creditCards = pgTable(
  'credit_cards',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    accountId: uuid()
      .notNull()
      .references(() => accounts.id),
    name: text().notNull(),
    brand: text({ enum: CARD_BRANDS }).notNull(),
    level: text({ enum: CARD_LEVELS }).notNull(),
    lastFour: text(),
    limit: numeric({ precision: 20, scale: 4 }),
    /** Del último resumen cargado. Lo escribe la carga de resúmenes, no el usuario. */
    closingDay: integer(),
    dueDay: integer(),
    ...timestamps,
  },
  (t) => [index('credit_cards_user_id_idx').on(t.userId)],
);
