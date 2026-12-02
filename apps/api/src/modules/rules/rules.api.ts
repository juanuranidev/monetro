import { Injectable } from '@nestjs/common';
import {
  type Rule,
  type RuleAction,
  type RuleInput,
  ruleInputSchema,
  type UpdateRuleInput,
  updateRuleSchema,
} from '@monetro/shared';
import { and, asc, eq, isNull, max } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { CategoriesApi } from '../categories/index.js';
import { applyRules, evaluateRules, ruleMatches, type RuleSubject } from './domain/engine.js';
import { rules } from './infrastructure/rules.schema.js';

const notFound = () => new DomainError('NOT_FOUND', 'Regla no encontrada');

const toRule = (row: typeof rules.$inferSelect): Rule => ({
  id: row.id,
  name: row.name,
  priority: row.priority,
  enabled: row.enabled,
  match: row.match,
  conditions: row.conditions,
  actions: row.actions,
});

@Injectable()
export class RulesApi {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly categories: CategoriesApi,
  ) {}

  async list(userId: string) {
    const rows = await this.db
      .select()
      .from(rules)
      .where(and(eq(rules.userId, userId), isNull(rules.deletedAt)))
      .orderBy(asc(rules.priority));
    return rows.map(toRule);
  }

  async get(userId: string, id: string) {
    const [row] = await this.db.select().from(rules).where(this.owned(userId, id));
    if (!row) throw notFound();
    return toRule(row);
  }

  /** Las reglas nuevas van al final: las que ya existían mantienen su prioridad. */
  async create(userId: string, input: RuleInput) {
    const data = ruleInputSchema.parse(input);
    await this.assertCategories(userId, data.actions);
    const [last] = await this.db
      .select({ priority: max(rules.priority) })
      .from(rules)
      .where(and(eq(rules.userId, userId), isNull(rules.deletedAt)));
    const [row] = await this.db
      .insert(rules)
      .values({ id: uuidv7(), userId, priority: (last?.priority ?? 0) + 1, ...data })
      .returning();
    return toRule(row!);
  }

  async update(userId: string, id: string, input: UpdateRuleInput) {
    const data = updateRuleSchema.parse(input);
    if (data.actions) await this.assertCategories(userId, data.actions);
    const [row] = await this.db
      .update(rules)
      .set({ ...data, updatedAt: new Date() })
      .where(this.owned(userId, id))
      .returning();
    if (!row) throw notFound();
    return toRule(row);
  }

  async remove(userId: string, id: string) {
    const [row] = await this.db
      .update(rules)
      .set({ deletedAt: new Date() })
      .where(this.owned(userId, id))
      .returning({ id: rules.id });
    if (!row) throw notFound();
  }

  /** Recibe todas las reglas en el orden nuevo y les reasigna la prioridad 1, 2, 3… */
  async reorder(userId: string, ids: string[]) {
    const current = await this.list(userId);
    if (ids.length !== current.length || !current.every((r) => ids.includes(r.id))) {
      throw new DomainError('VALIDATION_ERROR', 'El orden tiene que incluir todas tus reglas');
    }
    await this.db.transaction(async (tx) => {
      for (const [i, id] of ids.entries()) {
        await tx
          .update(rules)
          .set({ priority: i + 1 })
          .where(this.owned(userId, id));
      }
    });
    return this.list(userId);
  }

  // --- Para otros módulos

  async evaluate(userId: string, subject: RuleSubject) {
    return evaluateRules(await this.list(userId), subject);
  }

  /** Efectos y reglas que los aportaron, para guardar qué se aplicó a un movimiento. */
  async applyTo(userId: string, subject: RuleSubject) {
    return applyRules(await this.list(userId), subject);
  }

  /** Una regla deshabilitada nunca coincide, tampoco al aplicarla a movimientos existentes. */
  matches(rule: Rule, subject: RuleSubject) {
    return rule.enabled && ruleMatches(rule, subject);
  }

  private async assertCategories(userId: string, actions: RuleAction[]) {
    for (const a of actions) {
      if (a.type === 'set_category') await this.categories.assertOwned(userId, a.categoryId);
    }
  }

  private owned(userId: string, id: string) {
    return and(eq(rules.id, id), eq(rules.userId, userId), isNull(rules.deletedAt));
  }
}
