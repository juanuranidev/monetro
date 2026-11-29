import {
  type Account,
  type Category,
  type CreditCard,
  LABELS,
  type Rule,
  RULE_ACTION_LABELS,
  RULE_LABELS,
  type RuleAction,
  type RuleCondition,
} from '@monetro/shared';

export interface Lookups {
  accounts: Account[];
  cards: CreditCard[];
  categories: Category[];
}

export function describeValue(c: RuleCondition, l: Lookups) {
  switch (c.field) {
    case 'type':
      return LABELS.transactionType[c.value as 'income' | 'expense'] ?? c.value;
    case 'accountId':
      return l.accounts.find((a) => a.id === c.value)?.name ?? 'una cuenta borrada';
    case 'creditCardId':
      return l.cards.find((x) => x.id === c.value)?.name ?? 'una tarjeta borrada';
    case 'amount':
      return `$ ${Number(c.value).toLocaleString('es-AR')}`;
    default:
      return `«${c.value}»`;
  }
}

export const describeCondition = (c: RuleCondition, l: Lookups) =>
  `${RULE_LABELS.field[c.field].toLowerCase()} ${RULE_LABELS.operator[c.operator]} ${describeValue(c, l)}`;

export function describeAction(a: RuleAction, l: Lookups) {
  if (a.type === 'set_category') {
    const cat = l.categories.find((c) => c.id === a.categoryId);
    return `${RULE_ACTION_LABELS.set_category.toLowerCase()} ${cat ? `${cat.emoji} ${cat.name}` : '(borrada)'}`;
  }
  if (a.type === 'set_description')
    return `${RULE_ACTION_LABELS.set_description.toLowerCase()} «${a.value}»`;
  return RULE_ACTION_LABELS.exclude_from_stats.toLowerCase();
}

/** "Si la descripción contiene «UBER» → asignar la categoría 🚌 Transporte". */
export function describeRule(rule: Rule, l: Lookups) {
  const joiner = rule.match === 'all' ? ' y ' : ' o ';
  return {
    when: `Si ${rule.conditions.map((c) => describeCondition(c, l)).join(joiner)}`,
    then: rule.actions.map((a) => describeAction(a, l)).join(', '),
  };
}
