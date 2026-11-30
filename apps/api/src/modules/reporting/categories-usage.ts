import type { CategoryUsage } from '@monetro/shared';
import { sql } from 'drizzle-orm';
import type { Db } from '../../database/database.module.js';

type RuleRow = { id: string; name: string; categoryId: string };

/**
 * Uso de cada categoría del usuario: movimientos, último uso y reglas que la asignan.
 * Lectura directa de las tablas de categories, transactions y rules (como el resto de reporting).
 */
export async function categoriesUsage(db: Db, userId: string): Promise<CategoryUsage[]> {
  const [catsRes, rulesRes] = await Promise.all([
    db.execute<{ categoryId: string; movements: number; lastUsedAt: string | null }>(sql`
      select c.id as "categoryId",
             (select count(*)::int from transactions t
               where t.category_id = c.id and t.deleted_at is null) as movements,
             (select max(t.occurred_at)::text from transactions t
               where t.category_id = c.id and t.deleted_at is null) as "lastUsedAt"
      from categories c
      where c.user_id = ${userId} and c.deleted_at is null`),
    db.execute<RuleRow>(sql`
      select r.id, r.name, a->>'categoryId' as "categoryId"
      from rules r cross join lateral jsonb_array_elements(r.actions) a
      where r.user_id = ${userId} and r.deleted_at is null
        and a->>'type' = 'set_category'
      order by r.priority`),
  ]);
  const cats = catsRes.rows;
  const rules = rulesRes.rows;
  return cats.map((c) => ({
    categoryId: c.categoryId,
    movements: c.movements,
    lastUsedAt: c.lastUsedAt,
    rules: rules
      .filter((r: RuleRow) => r.categoryId === c.categoryId)
      .map((r: RuleRow) => ({ id: r.id, name: r.name })),
  }));
}
