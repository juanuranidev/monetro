import type { RuleAction, RuleCondition } from '@monetro/shared';
import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';

export const rules = pgTable(
  'rules',
  {
    id: uuid().primaryKey(),
    userId: uuid().notNull(),
    name: text().notNull(),
    /** Menor número = se evalúa primero. */
    priority: integer().notNull(),
    enabled: boolean().notNull().default(true),
    match: text({ enum: ['all', 'any'] })
      .notNull()
      .default('all'),
    conditions: jsonb().$type<RuleCondition[]>().notNull(),
    actions: jsonb().$type<RuleAction[]>().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    deletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('rules_user_priority_idx').on(t.userId, t.priority)],
);
