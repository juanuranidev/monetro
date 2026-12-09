import { describe, expect, it } from 'vitest';
import { dueDateIn, isActiveIn, statusOf } from './occurrences.js';

describe('gastos fijos: fechas de vencimiento', () => {
  it('usa el día pedido cuando el mes lo tiene', () => {
    expect(dueDateIn('2026-11', 10)).toBe('2026-11-10');
  });

  it('vence el último día cuando el mes no llega al día pedido', () => {
    expect(dueDateIn('2026-02', 31)).toBe('2026-02-28');
    expect(dueDateIn('2028-02', 31)).toBe('2028-02-29');
    expect(dueDateIn('2026-04', 31)).toBe('2026-04-30');
  });
});

describe('gastos fijos: vigencia', () => {
  const open = { dayOfMonth: 5, startPeriod: '2026-03', endPeriod: null, intervalMonths: 1 };

  it('sin fin, aplica desde el mes de inicio en adelante', () => {
    expect(isActiveIn(open, '2026-02')).toBe(false);
    expect(isActiveIn(open, '2026-03')).toBe(true);
    expect(isActiveIn(open, '2031-12')).toBe(true);
  });

  it('con fin, el último mes de vigencia cuenta y el siguiente no', () => {
    const capped = { ...open, endPeriod: '2026-06' };
    expect(isActiveIn(capped, '2026-06')).toBe(true);
    expect(isActiveIn(capped, '2026-07')).toBe(false);
  });
});

describe('gastos fijos: frecuencia', () => {
  it('cada 3 meses toca en el mes de inicio y de ahí cada tres, también al cambiar de año', () => {
    const q = { dayOfMonth: 5, startPeriod: '2026-11', endPeriod: null, intervalMonths: 3 };
    expect(isActiveIn(q, '2026-11')).toBe(true);
    expect(isActiveIn(q, '2026-12')).toBe(false);
    expect(isActiveIn(q, '2027-02')).toBe(true);
  });
});

describe('gastos fijos: estado', () => {
  it('pendiente hasta el día de vencimiento inclusive, vencido después', () => {
    expect(statusOf('2026-11-10', '2026-11-10')).toBe('pending');
    expect(statusOf('2026-11-10', '2026-11-09')).toBe('pending');
    expect(statusOf('2026-11-10', '2026-11-11')).toBe('overdue');
  });
});
