import { describe, expect, it } from 'vitest';
import { matchedBy, suggestPayments, type PaymentCandidate } from './matching.js';

const expense = { expectedAmount: '134750', matchHint: 'expensas' };

const candidate = (id: string, description: string, amount: string, occurredAt = '2026-11-05') =>
  ({
    transactionId: id,
    description,
    amount,
    currency: 'ARS',
    occurredAt,
  }) as PaymentCandidate;

describe('gastos fijos: coincidencia de pagos', () => {
  it('coincide por monto dentro de ±10%', () => {
    expect(matchedBy(expense, { description: 'Pago consorcio', amount: '148000' })).toBe('amount');
    expect(matchedBy(expense, { description: 'Pago consorcio', amount: '121275' })).toBe('amount');
  });

  it('no coincide con un monto más lejos de ±10%', () => {
    expect(matchedBy(expense, { description: 'Pago consorcio', amount: '160000' })).toBeNull();
  });

  it('coincide por texto aunque el monto sea otro, sin distinguir tildes ni mayúsculas', () => {
    expect(matchedBy(expense, { description: 'EXPÉNSAS noviembre', amount: '9000' })).toBe('text');
  });

  it('coincide por las dos cosas', () => {
    expect(matchedBy(expense, { description: 'Expensas edificio', amount: '140000' })).toBe('both');
  });

  it('sin texto guardado, solo cuenta el monto', () => {
    const noHint = { expectedAmount: '134750', matchHint: null };
    expect(matchedBy(noHint, { description: 'Expensas', amount: '9000' })).toBeNull();
  });

  it('ordena: coincidencia completa primero, después texto, después monto; empate por cercanía', () => {
    const result = suggestPayments(expense, [
      candidate('a', 'Pago varios', '134000'),
      candidate('b', 'Expensas', '9000'),
      candidate('c', 'Expensas edificio', '140000'),
      candidate('d', 'Pago consorcio', '134750'),
      candidate('e', 'Pago lejano', '999999'),
    ]);
    expect(result.map((s) => [s.transactionId, s.matchedBy])).toEqual([
      ['c', 'both'],
      ['b', 'text'],
      ['d', 'amount'],
      ['a', 'amount'],
    ]);
  });
});
