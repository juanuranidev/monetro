import {
  currentMonthRange,
  inRange,
  isEmptyRange,
  normalizeRange,
  type ImportRange,
} from '@monetro/shared';
import { describe, expect, it } from 'vitest';

describe('normalizeRange', () => {
  it('todo lo que haya no tiene límites', () => {
    expect(normalizeRange({ mode: 'all' })).toEqual({ from: null, to: null });
  });

  it('hasta una fecha deja el desde abierto', () => {
    expect(normalizeRange({ mode: 'until', to: '2026-06-15' })).toEqual({
      from: null,
      to: '2026-06-15',
    });
  });

  it('un mes va del día 1 al último día, incluido febrero bisiesto', () => {
    expect(normalizeRange({ mode: 'month', month: '2028-02' })).toEqual({
      from: '2028-02-01',
      to: '2028-02-29',
    });
    expect(normalizeRange({ mode: 'month', month: '2026-02' })).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    });
    expect(normalizeRange({ mode: 'month', month: '2026-12' })).toEqual({
      from: '2026-12-01',
      to: '2026-12-31',
    });
  });

  it('rechaza un mes mal formado', () => {
    expect(() => normalizeRange({ mode: 'month', month: '2026-13' })).toThrow();
  });
});

describe('inRange', () => {
  const dec: ImportRange = { from: '2026-12-01', to: '2026-12-31' };

  it('incluye los dos extremos', () => {
    expect(inRange('2026-12-01', dec)).toBe(true);
    expect(inRange('2026-12-31', dec)).toBe(true);
  });

  it('excluye el día anterior y el posterior', () => {
    expect(inRange('2026-11-30', dec)).toBe(false);
    expect(inRange('2027-01-01', dec)).toBe(false);
  });

  it('sin límites incluye todo', () => {
    expect(inRange('1999-01-01', { from: null, to: null })).toBe(true);
  });
});

describe('isEmptyRange', () => {
  it('desde posterior a hasta es vacío', () => {
    expect(isEmptyRange({ from: '2026-06-02', to: '2026-06-01' })).toBe(true);
  });

  it('el mismo día no es vacío', () => {
    expect(isEmptyRange({ from: '2026-06-01', to: '2026-06-01' })).toBe(false);
  });
});

describe('currentMonthRange', () => {
  it('usa el mes en Buenos Aires, no en UTC', () => {
    // 2026-12-01 02:00 UTC todavía es 30/11 en Buenos Aires (UTC-3).
    const now = new Date('2026-12-01T02:00:00Z');
    expect(currentMonthRange(now)).toEqual({ from: '2026-11-01', to: '2026-11-30' });
  });
});
