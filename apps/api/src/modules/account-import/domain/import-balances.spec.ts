import { Decimal } from 'decimal.js';
import { describe, expect, it } from 'vitest';
import { importBalances } from './import-balances.js';

// Datos inventados.
describe('importBalances', () => {
  it('suma al saldo del corte los movimientos posteriores y no los descuenta del inicial', () => {
    const out = importBalances({
      bankBalance: '600000.0000',
      cutDate: '2026-11-26',
      fixedDepositsTotal: new Decimal('76300000'),
      movements: [
        { date: '2026-11-27', type: 'income', amount: '3786297.65' },
        { date: '2026-12-01', type: 'expense', amount: '31306.30' },
        { date: '2026-12-02', type: 'income', amount: '500000.00' },
      ],
    });
    expect(out.final.toFixed(2)).toBe('4854991.35');
    expect(out.initial.toFixed(2)).toBe('76900000.00');
  });

  it('los movimientos hasta el corte ya están en el saldo: se restan del inicial y no cambian el final', () => {
    const out = importBalances({
      bankBalance: '1234567.8900',
      cutDate: '2026-11-26',
      fixedDepositsTotal: new Decimal('1000000'),
      movements: [
        { date: '2026-11-25', type: 'income', amount: '1500.50' },
        { date: '2026-11-24', type: 'expense', amount: '300' },
      ],
    });
    expect(out.initial.toFixed(4)).toBe('2233367.3900');
    expect(out.final.toFixed(4)).toBe('1234567.8900');
  });
});
