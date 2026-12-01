import type { Rule, RuleCondition } from './rules.js';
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
const normalize = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim();

function matches(c: RuleCondition, s: RuleSubject) {
  switch (c.field) {
    case 'description': {
      const text = normalize(s.description);
      const value = normalize(c.value);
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

/**
 * Recorre las reglas activas en orden de prioridad: para cada tipo de acción gana la primera
 * regla que coincide.
 */
export function evaluateRules(rules: Rule[], s: RuleSubject): RuleEffects {
  const effects: RuleEffects = {};
  for (const rule of [...rules].sort((a, b) => a.priority - b.priority)) {
    if (!rule.enabled || !ruleMatches(rule, s)) continue;
    for (const action of rule.actions) {
      if (action.type === 'set_category') effects.categoryId ??= action.categoryId;
      if (action.type === 'exclude_from_stats') effects.excludeFromStats = true;
      if (action.type === 'set_description') effects.description ??= action.value;
    }
  }
  return effects;
}
