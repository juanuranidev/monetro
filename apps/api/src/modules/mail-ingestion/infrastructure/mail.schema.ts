import { IMPORT_STATUSES } from '@monetro/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  index,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { PendingMovement } from '@monetro/shared';

export const mailboxes = pgTable(
  'mailboxes',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    email: text().notNull(),
    /** Contraseña de aplicación cifrada con AES-256-GCM (ver common/crypto). */
    passwordSealed: text().notNull(),
    /** Cuenta para los débitos. Null: esos avisos quedan pendientes de asignar. Sin FK (módulo accounts). */
    defaultAccountId: uuid(),
    enabled: boolean().notNull().default(true),
    lastSyncAt: timestamp({ withTimezone: true }),
    lastError: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('mailboxes_user_email_key')
      .on(t.userId, t.email)
      .where(sql`${t.deletedAt} is null`),
  ],
);

/** Un registro por mail procesado: deduplica por Message-ID y deja el historial visible. */
export const importedEmails = pgTable(
  'imported_emails',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    mailboxId: uuid()
      .notNull()
      .references(() => mailboxes.id),
    messageId: text().notNull(),
    from: text().notNull(),
    subject: text().notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull(),
    status: text({ enum: IMPORT_STATUSES }).notNull(),
    detail: text(),
    /** Texto del mail tal como lo leyó la plantilla, para comparar con el movimiento. */
    excerpt: text(),
    transactionId: uuid(),
    /** Movimiento que espera destino (solo `pending_assignment`). */
    movement: jsonb().$type<PendingMovement>(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('imported_emails_user_message_key').on(t.userId, t.messageId),
    index('imported_emails_transaction_idx').on(t.transactionId),
    index('imported_emails_user_created_idx').on(t.userId, t.createdAt),
  ],
);
