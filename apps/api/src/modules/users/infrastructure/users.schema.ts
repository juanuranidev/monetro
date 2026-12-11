import {
  DATE_FORMATS,
  EQUIVALENT_CURRENCIES,
  DEFAULT_TRANSFER_KEYWORDS,
  type DashboardLayout,
  IMPORT_MODES,
  TRANSFER_MATCH_MODES,
  type TutorialKey,
} from '@monetro/shared';
import { sql } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

export const users = pgTable(
  'users',
  {
    id: uuid().primaryKey(),
    name: text().notNull(),
    email: text().notNull(),
    passwordHash: text().notNull(),
    // Data URL de la foto de perfil (ver avatarSchema en @monetro/shared); null si no tiene.
    avatar: text(),
    importMode: text({ enum: IMPORT_MODES }).notNull().default('pending_review'),
    showUsdEquivalent: boolean().notNull().default(false),
    dateFormat: text({ enum: DATE_FORMATS }).notNull().default('dd mmm yyyy'),
    fullDescriptions: boolean().notNull().default(false),
    // null: automático (una línea según el ancho de la pantalla).
    descriptionMaxChars: integer(),
    // Al categorizar una pata de transferencia, la otra pata recibe la misma categoría.
    propagateTransferCategory: boolean().notNull().default(true),
    // Los plazos fijos valen capital + interés devengado sin cobrar; apagada, solo el capital.
    includeAccruedInterest: boolean().notNull().default(true),
    // Moneda del equivalente en los totales de Cuentas; null: sin equivalente.
    equivalentCurrency: text({ enum: EQUIVALENT_CURRENCIES }),
    // Emparejado de transferencias entre cuentas propias (ver userSettingsSchema).
    transferMatchMode: text({ enum: TRANSFER_MATCH_MODES }).notNull().default('suggest'),
    transferMatchDays: integer().notNull().default(0),
    transferMatchDescription: boolean().notNull().default(true),
    transferMatchKeywords: jsonb()
      .$type<string[]>()
      .notNull()
      .default(sql.raw(`'${JSON.stringify(DEFAULT_TRANSFER_KEYWORDS)}'::jsonb`)),
    // null: todavía no lo ordenó, ve DEFAULT_DASHBOARD_LAYOUT.
    dashboardLayout: jsonb().$type<DashboardLayout>(),
    // Tutoriales de pantalla ya vistos o salteados.
    tutorialsSeen: jsonb()
      .$type<TutorialKey[]>()
      .notNull()
      .default(sql`'[]'::jsonb`),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    uniqueIndex('users_email_key')
      .on(t.email)
      .where(sql`${t.deletedAt} is null`),
  ],
);
