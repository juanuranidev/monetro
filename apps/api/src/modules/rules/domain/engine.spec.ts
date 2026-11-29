import type { Rule } from '@monetro/shared';
import { evaluateRules, type RuleSubject } from './engine.js';

const subject: RuleSubject = {
  description: 'UBER *TRIP Café',
  amount: '2500.50',
  type: 'expense',
  accountId: 'acc',
  creditCardId: 'card',
};

const rule = (over: Partial<Rule>): Rule => ({
  id: 'r',
  name: 'r',
  priority: 1,
  enabled: true,
  match: 'all',
  conditions: [{ field: 'description', operator: 'contains', value: 'uber' }],
  actions: [{ type: 'set_category', categoryId: 'transporte' }],
  ...over,
});

describe('evaluateRules', () => {
  it('compara sin mayúsculas ni tildes', () => {
    const r = rule({ conditions: [{ field: 'description', operator: 'contains', value: 'CAFE' }] });
    expect(evaluateRules([r], subject)).toEqual({ categoryId: 'transporte' });
  });

  it('gana la regla de mayor prioridad para cada tipo de acción', () => {
    const effects = evaluateRules(
      [
        rule({
          id: 'b',
          priority: 2,
          actions: [{ type: 'set_category', categoryId: 'otra' }, { type: 'exclude_from_stats' }],
        }),
        rule({ id: 'a', priority: 1 }),
      ],
      subject,
    );
    expect(effects).toEqual({ categoryId: 'transporte', excludeFromStats: true });
  });

  it('respeta "todas" y "alguna", montos y reglas apagadas', () => {
    const conditions = [
      { field: 'amount', operator: 'gt', value: '3000' },
      { field: 'type', operator: 'equals', value: 'expense' },
    ] as Rule['conditions'];
    expect(evaluateRules([rule({ conditions })], subject)).toEqual({});
    expect(evaluateRules([rule({ conditions, match: 'any' })], subject)).toEqual({
      categoryId: 'transporte',
    });
    expect(evaluateRules([rule({ enabled: false })], subject)).toEqual({});
    const exact = [{ field: 'amount', operator: 'equals', value: '2500.5' }] as Rule['conditions'];
    expect(evaluateRules([rule({ conditions: exact })], subject)).toEqual({
      categoryId: 'transporte',
    });
  });

  it('cambia la descripción', () => {
    const r = rule({ actions: [{ type: 'set_description', value: 'Uber' }] });
    expect(evaluateRules([r], subject)).toEqual({ description: 'Uber' });
  });
});
