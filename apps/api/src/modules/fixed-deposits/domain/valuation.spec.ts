import { describe, expect, it } from 'vitest';
import { daysBetweenDates as daysBetween } from '@monetro/shared';
import { interestAt, statusAt, valueAt } from './valuation.js';

const base = {
  principal: '1000000',
  tna: '30',
  startDate: '2026-01-01',
  maturityDate: '2026-03-02', // 60 días
};

describe('valuación de plazos fijos', () => {
  it('cuenta días corridos entre fechas', () => {
    expect(daysBetween('2026-01-01', '2026-03-02')).toBe(60);
  });

  it('devenga interés simple a TNA / 365 hasta hoy', () => {
    // 1.000.000 × 30% × 30 / 365 = 24.657,5342
    expect(interestAt({ ...base, asOf: '2026-01-31' }).toFixed(4)).toBe('24657.5342');
  });

  it('no devenga antes del inicio', () => {
    expect(interestAt({ ...base, asOf: '2025-12-20' }).toFixed(4)).toBe('0.0000');
  });

  it('se planta en el vencimiento', () => {
    const full = interestAt({ ...base, asOf: '2026-03-02' });
    expect(interestAt({ ...base, asOf: '2027-01-01' }).equals(full)).toBe(true);
    expect(full.toFixed(4)).toBe('49315.0685');
  });

  it('el valor suma el interés devengado sin cobrar solo si se pide', () => {
    const at = { ...base, asOf: '2026-01-31' };
    expect(valueAt(at, true).toFixed(4)).toBe('1024657.5342');
    expect(valueAt(at, false).toFixed(4)).toBe('1000000.0000');
  });

  it('el estado sale de la fecha de vencimiento y del cobro', () => {
    expect(statusAt({ maturityDate: '2026-03-02', settledAt: null, asOf: '2026-02-01' })).toBe(
      'vigente',
    );
    expect(statusAt({ maturityDate: '2026-03-02', settledAt: null, asOf: '2026-03-02' })).toBe(
      'vencido',
    );
    expect(
      statusAt({ maturityDate: '2026-03-02', settledAt: '2026-03-02', asOf: '2026-04-01' }),
    ).toBe('cobrado');
  });
});
