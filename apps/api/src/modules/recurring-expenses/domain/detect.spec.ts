import { describe, expect, it } from 'vitest';
import { detectRecurring, type PastExpense } from './detect.js';

let n = 0;
const expense = (description: string, amount: string, day: string): PastExpense => ({
  id: String(++n),
  description,
  amount,
  currency: 'ARS',
  accountId: 'cuenta',
  creditCardId: null,
  categoryId: null,
  day,
});

describe('gastos fijos: detección de repetidos', () => {
  it('propone lo mensual con el último monto y día, aunque cambien los números del texto', () => {
    const [found] = detectRecurring(
      [
        expense('NETFLIX.COM 0011', '8000', '2026-09-12'),
        expense('Netflix.com 0022', '9000', '2026-10-13'),
        expense('Netflix.com 0033', '9500', '2026-11-12'),
      ],
      '2026-12',
    );
    expect(found).toMatchObject({
      name: 'Netflix.com 0033',
      amount: '9500',
      dayOfMonth: 12,
      intervalMonths: 1,
      matchHint: 'Netflix.com',
      startPeriod: '2026-11',
      times: 3,
    });
  });

  it('reconoce cada 2 meses con tres cobros', () => {
    const rows = ['2026-07-05', '2026-09-05', '2026-11-05'].map((d) => expense('Agua', '30000', d));
    expect(detectRecurring(rows, '2026-12')[0]).toMatchObject({ intervalMonths: 2, times: 3 });
  });

  it('no propone compras sueltas, varias por mes, montos dispares ni lo que ya se dejó de pagar', () => {
    const rows = [
      expense('Coto', '20000', '2026-10-03'),
      expense('Coto', '21000', '2026-11-03'),
      expense('Coto', '19000', '2026-11-18'),
      expense('Shell', '10000', '2026-10-08'),
      expense('Shell', '90000', '2026-11-08'),
      expense('Gimnasio viejo', '62000', '2026-05-01'),
      expense('Gimnasio viejo', '62000', '2026-06-01'),
      expense('Zapatillas', '90000', '2026-11-01'),
    ];
    expect(detectRecurring(rows, '2026-12')).toEqual([]);
  });
});
