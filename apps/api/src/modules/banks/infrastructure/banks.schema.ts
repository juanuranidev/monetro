import { boolean, index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';

export const banks = pgTable(
  'banks',
  {
    id: uuid().primaryKey(),
    /** Null: catálogo compartido. Con valor: banco propio del usuario. */
    userId: uuid(),
    /** Identifica al banco del catálogo (y su plantilla). Null para los propios. */
    slug: text(),
    name: text().notNull(),
    emoji: text().notNull(),
    status: text({ enum: ['disponible', 'proximamente', 'propio'] }).notNull(),
    mailImport: boolean().notNull().default(false),
    fixedDepositImport: boolean().notNull().default(false),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('banks_slug_uidx')
      .on(t.slug)
      .where(sql`${t.slug} is not null`),
    index('banks_user_id_idx').on(t.userId),
  ],
);
