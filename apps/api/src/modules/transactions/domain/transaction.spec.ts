import { Money } from './money.js';
import { Transaction } from './transaction.js';

const base = {
  userId: 'u',
  type: 'expense' as const,
  description: 'Super',
  occurredAt: new Date(),
  categoryId: null,
  status: 'confirmed' as const,
  source: 'manual' as const,
  excludeFromStats: false,
};
const arsAccount = { accountId: 'a', currency: 'ARS' as const, creditCardId: null };

describe('Money', () => {
  it('guarda 4 decimales sin perder precisión', () => {
    expect(Money.of('0.1', 'ARS').toString()).toBe('0.1000');
    expect(Money.of('9999999999999999.9999', 'ARS').toString()).toBe('9999999999999999.9999');
  });

  it('rechaza cero, negativos, más de 4 decimales y más de 16 enteros', () => {
    for (const bad of ['0', '-5', '1.23456', '12345678901234567']) {
      expect(() => Money.of(bad, 'ARS')).toThrow();
    }
  });
});

describe('Transaction', () => {
  it('sin tarjeta exige la moneda de la cuenta', () => {
    expect(() =>
      Transaction.create({ ...base, amount: '10', currency: 'USD' }, arsAccount),
    ).toThrow(/ARS/);
    expect(Transaction.create({ ...base, amount: '10', currency: 'ARS' }, arsAccount)).toBeTruthy();
  });

  it('con tarjeta acepta dólares en una cuenta en pesos', () => {
    const card = { ...arsAccount, creditCardId: 'c' };
    expect(Transaction.create({ ...base, amount: '10', currency: 'USD' }, card)).toBeTruthy();
  });

  it('al editar vuelve a validar la moneda', () => {
    const card = { ...arsAccount, creditCardId: 'c' };
    const tx = Transaction.create({ ...base, amount: '10', currency: 'USD' }, card);
    expect(() => tx.update({}, arsAccount)).toThrow(/ARS/);
  });
});
