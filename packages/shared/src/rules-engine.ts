import type { Rule, RuleAction, RuleCondition } from './rules.js';
import type { TransactionType } from './transaction-type.js';
import { Decimal } from 'decimal.js';

/** Lo que una regla mira de un movimiento. */
export interface RuleSubject {
  description: string;
  amount: string;
  type: TransactionType;
  accountId: string;
  creditCardId: string | null;
}

export interface RuleEffects {
  categoryId?: string;
  excludeFromStats?: true;
  description?: string;
}

/** Sin mayúsculas ni tildes: "Café" coincide con "CAFE". */
export const foldText = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

function matches(c: RuleCondition, s: RuleSubject) {
  switch (c.field) {
    case 'description': {
      const text = foldText(s.description);
      const value = foldText(c.value);
      if (c.operator === 'contains') return text.includes(value);
      if (c.operator === 'starts_with') return text.startsWith(value);
      return text === value;
    }
    case 'amount': {
      const cmp = new Decimal(s.amount).comparedTo(c.value);
      return c.operator === 'gt' ? cmp > 0 : c.operator === 'lt' ? cmp < 0 : cmp === 0;
    }
    case 'type':
      return s.type === c.value;
    case 'accountId':
      return s.accountId === c.value;
    case 'creditCardId':
      return s.creditCardId === c.value;
  }
}

export const ruleMatches = (rule: Rule, s: RuleSubject) =>
  rule.match === 'all'
    ? rule.conditions.every((c) => matches(c, s))
    : rule.conditions.some((c) => matches(c, s));

/** Una regla que aportó efectos al movimiento, y cuáles tipos de acción aportó. */
export interface RuleApplication {
  rule: Rule;
  kinds: RuleAction['type'][];
}

/**
 * Recorre las reglas activas en orden de prioridad: para categoría y descripción gana la primera
 * regla que coincide; la exclusión se suma. Devuelve los efectos y qué regla aportó cada uno.
 */
export function applyRules(
  rules: Rule[],
  s: RuleSubject,
): { effects: RuleEffects; applications: RuleApplication[] } {
  const effects: RuleEffects = {};
  const applications: RuleApplication[] = [];
  for (const rule of [...rules].sort((a, b) => a.priority - b.priority)) {
    if (!rule.enabled || !ruleMatches(rule, s)) continue;
    const kinds: RuleAction['type'][] = [];
    for (const action of rule.actions) {
      if (action.type === 'set_category' && effects.categoryId === undefined) {
        effects.categoryId = action.categoryId;
        kinds.push(action.type);
      }
      if (action.type === 'exclude_from_stats') {
        effects.excludeFromStats = true;
        kinds.push(action.type);
      }
      if (action.type === 'set_description' && effects.description === undefined) {
        effects.description = action.value;
        kinds.push(action.type);
      }
    }
    if (kinds.length > 0) applications.push({ rule, kinds });
  }
  return { effects, applications };
}

export function evaluateRules(rules: Rule[], s: RuleSubject): RuleEffects {
  return applyRules(rules, s).effects;
}
