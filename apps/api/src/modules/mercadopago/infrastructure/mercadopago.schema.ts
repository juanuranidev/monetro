import { sql } from 'drizzle-orm';
import { boolean, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';

/** Una conexión por usuario: el Access Token de producción de su propia app de Mercado Pago. */
export const mercadopagoConnections = pgTable(
  'mercadopago_connections',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    // Sin FK: la tabla accounts es del módulo accounts.
    accountId: uuid().notNull(),
    mpUserId: text().notNull(),
    /** Access Token cifrado con AES-256-GCM (ver common/crypto). */
    tokenSealed: text().notNull(),
    /** Saldo real a nivelar tras la primera sincronización; null cuando ya se niveló. */
    pendingBalance: text(),
    enabled: boolean().notNull().default(true),
    lastSyncAt: timestamp({ withTimezone: true }),
    /** Creación del último reporte de cuenta ya importado; a partir de ahí se traen los nuevos. */
    lastReportAt: timestamp({ withTimezone: true }),
    lastError: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('mercadopago_connections_user_key')
      .on(t.userId)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** Un registro por línea del reporte que se procesó: deduplica por SOURCE_ID + tipo de movimiento. */
export const mercadopagoPayments = pgTable(
  'mercadopago_payments',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    paymentId: text().notNull(),
    status: text({ enum: ['imported', 'ignored', 'failed'] }).notNull(),
    detail: text(),
    transactionId: uuid(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex('mercadopago_payments_user_payment_key').on(t.userId, t.paymentId)],
);
