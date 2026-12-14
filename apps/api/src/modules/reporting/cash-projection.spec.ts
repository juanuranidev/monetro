import { Decimal } from 'decimal.js';
import { describe, expect, it } from 'vitest';
import {
  cardPayments,
  monthEnd,
  projectCash,
  statementOf,
  type RawCashEvent,
} from './cash-projection.js';

const ev = (
  date: string,
  amount: number,
  kind: RawCashEvent['kind'] = 'recurring',
): RawCashEvent => ({
  date,
  kind,
  label: 'x',
  amount: new Decimal(amount),
});

const base = {
  currency: 'ARS' as const,
  today: '2026-12-10',
  last: '2027-02-08',
  salary: { used: '0.00', average: null, count: 0, day: null },
  noRate: 0,
  cardsWithoutDates: 0,
};

describe('projectCash', () => {
  it('suma y resta cada evento en su día y marca el mínimo', () => {
    const p = projectCash({
      ...base,
      startBalance: new Decimal(1000),
      events: [ev('2026-12-15', -450), ev('2026-12-18', -380), ev('2026-12-25', 1050, 'extra')],
    });
    expect(p.days).toHaveLength(61);
    expect(p.days[0]).toEqual({ date: '2026-12-10', balance: '1000.00' });
    expect(p.endOfMonth).toEqual({ date: '2026-12-31', balance: '1220.00' });
    expect(p.lowest).toEqual({ date: '2026-12-18', balance: '170.00' });
    expect(p.in30.date).toBe('2027-01-09');
    expect(p.in60).toEqual({ date: '2027-02-08', balance: '1220.00' });
    expect(p.firstNegative).toBeNull();
  });

  it('avisa el primer día en negativo', () => {
    const p = projectCash({
      ...base,
      startBalance: new Decimal(100),
      events: [ev('2026-12-12', -300)],
    });
    expect(p.firstNegative).toBe('2026-12-12');
  });

  it('lo vencido y impago cuenta hoy; lo que pasa del horizonte no entra', () => {
    const p = projectCash({
      ...base,
      startBalance: new Decimal(500),
      events: [ev('2026-12-01', -100), ev('2027-03-01', -999)],
    });
    expect(p.days[0]!.balance).toBe('400.00');
    expect(p.events).toHaveLength(1);
    expect(p.in60.balance).toBe('400.00');
  });

  it('sin eventos el saldo no se mueve', () => {
    const p = projectCash({ ...base, startBalance: new Decimal(0), events: [] });
    expect(p.lowest.balance).toBe('0.00');
  });
});

describe('meses', () => {
  it('monthEnd: fin del mes N meses después', () => {
    expect(monthEnd('2026-12-10', 0)).toBe('2026-12-31');
    expect(monthEnd('2026-12-10', 2)).toBe('2027-02-28');
  });

  it('arma una fila por mes con sueldo, extras, gastos y tarjeta', () => {
    const p = projectCash({
      ...base,
      last: '2027-01-31',
      startBalance: new Decimal(1000),
      events: [
        ev('2026-12-20', 500, 'salary'),
        ev('2026-12-28', -100),
        ev('2027-01-05', -50, 'card'),
        ev('2027-01-20', 700, 'salary'),
        ev('2027-01-20', 300, 'extra'),
      ],
    });
    expect(p.months).toHaveLength(2);
    expect(p.months[0]).toMatchObject({
      month: '2026-12',
      salary: '500.00',
      fixed: '100.00',
      cards: '0.00',
      balance: '1400.00',
    });
    expect(p.months[1]).toMatchObject({
      month: '2027-01',
      salary: '700.00',
      extras: '300.00',
      cards: '50.00',
      balance: '2350.00',
    });
  });
});

describe('statementOf', () => {
  it('un consumo hasta el cierre va al resumen del mes; después, al siguiente', () => {
    expect(statementOf('2026-12-10', 20, 5)).toEqual({ closing: '2026-12-20', due: '2027-01-05' });
    expect(statementOf('2026-12-21', 20, 5)).toEqual({ closing: '2027-01-20', due: '2027-02-05' });
  });
  it('si el vencimiento es después del cierre en el mismo mes, vence ese mes', () => {
    expect(statementOf('2026-12-10', 20, 28)).toEqual({ closing: '2026-12-20', due: '2026-12-28' });
  });
  it('el mes corto toma el último día', () => {
    expect(statementOf('2027-02-10', 31, 31).closing).toBe('2027-02-28');
  });
});

describe('cardPayments', () => {
  const card = { id: 'c1', name: 'Visa', closingDay: 20, dueDay: 5 };
  const charge = (day: string, amount: number) => ({
    cardId: 'c1',
    day,
    amount: new Decimal(amount),
  });

  it('junta los consumos del ciclo en un pago el día del vencimiento', () => {
    const { events } = cardPayments(
      [card],
      [charge('2026-12-02', 100), charge('2026-12-15', 50)],
      '2026-12-10',
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ date: '2027-01-05', kind: 'card' });
    expect(events[0]!.amount.toString()).toBe('-150');
  });

  it('un resumen que ya venció se da por pagado', () => {
    const { events } = cardPayments([card], [charge('2026-11-10', 100)], '2026-12-10');
    expect(events).toHaveLength(0);
  });

  it('el resumen ya cerrado y todavía sin vencer sí cuenta', () => {
    const early = { ...card, closingDay: 5, dueDay: 15 };
    const { events } = cardPayments([early], [charge('2026-11-20', 70)], '2026-12-10');
    expect(events[0]).toMatchObject({ date: '2026-12-15' });
  });

  it('una tarjeta sin días de cierre y vencimiento no se proyecta y se cuenta', () => {
    const { events, withoutDates } = cardPayments(
      [{ ...card, closingDay: null }],
      [charge('2026-12-02', 100)],
      '2026-12-10',
    );
    expect(events).toHaveLength(0);
    expect(withoutDates).toBe(1);
  });
});
