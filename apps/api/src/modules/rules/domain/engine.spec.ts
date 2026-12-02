import type { Rule } from '@monetro/shared';
import { applyRules, evaluateRules, type RuleSubject } from './engine.js';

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

describe('applyRules', () => {
  it('registra qué regla aportó cada efecto: categoría gana la primera, exclusión se suma', () => {
    const categoria = rule({ id: 'cat-1', priority: 1 });
    const otraCategoria = rule({
      id: 'cat-2',
      priority: 2,
      actions: [{ type: 'set_category', categoryId: 'comida' }],
    });
    const excluye = rule({
      id: 'exc',
      priority: 3,
      actions: [{ type: 'exclude_from_stats' }],
    });
    const { effects, applications } = applyRules([categoria, otraCategoria, excluye], subject);
    expect(effects).toEqual({ categoryId: 'transporte', excludeFromStats: true });
    expect(applications.map((a) => [a.rule.id, a.kinds])).toEqual([
      ['cat-1', ['set_category']],
      ['exc', ['exclude_from_stats']],
    ]);
  });

  it('una regla que no aporta nada no se registra', () => {
    const { applications } = applyRules(
      [
        rule({ id: 'a', priority: 1 }),
        rule({ id: 'b', priority: 2, actions: [{ type: 'set_category', categoryId: 'comida' }] }),
      ],
      subject,
    );
    expect(applications.map((a) => a.rule.id)).toEqual(['a']);
  });
});
