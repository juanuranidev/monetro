import { index, pgTable, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Una fila por sesión. Del refresh token se guarda solo el hash. */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid().primaryKey(),
    // Sin FK: la tabla users es del módulo users.
    userId: uuid().notNull(),
    tokenHash: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)],
);
