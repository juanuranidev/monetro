import { describe, expect, it } from 'vitest';
import { addMonths, simulateCompoundInterest } from './compound-interest.js';

const base = {
  currency: 'ARS' as const,
  principal: '1000',
  startDate: '2026-01-01',
};

describe('interés compuesto', () => {
  it('mensual al 12% TNA: 1000 × 1,01^12 = 1126,83', () => {
    // i = 12% / 12 = 1% por mes. 1,01^12 = 1,126825...
    const sim = simulateCompoundInterest({ ...base, tna: '12', timesPerYear: 12, months: 12 });
    expect(sim.finalValue).toBe('1126.83');
    expect(sim.totalInterest).toBe('126.83');
    // TEA = 1,01^12 − 1 = 12,68%
    expect(sim.effectiveAnnualRate).toBe('12.68');
  });

  it('sin reinversión, el mismo caso da 1000 + 12% = 1120', () => {
    // Retirar 10 por mes deja el capital en 1000: 120 de interés en el año.
    const sim = simulateCompoundInterest({ ...base, tna: '12', timesPerYear: 12, months: 12 });
    expect(sim.withoutReinvestment.finalValue).toBe('1120.00');
    expect(sim.withoutReinvestment.totalInterest).toBe('120.00');
    // La diferencia es lo que rinde reinvertir: 1126,825 − 1120 = 6,825.
    expect(sim.reinvestmentGain).toBe('6.83');
  });

  it('anual al 37% TNA: una capitalización por año, TEA igual a la TNA', () => {
    const sim = simulateCompoundInterest({ ...base, tna: '37', timesPerYear: 1, months: 12 });
    expect(sim.finalValue).toBe('1370.00');
    expect(sim.effectiveAnnualRate).toBe('37.00');
    expect(sim.reinvestmentGain).toBe('0.00');
  });

  it('semestral al 10% TNA: 1000 × 1,05² = 1102,50', () => {
    const sim = simulateCompoundInterest({ ...base, tna: '10', timesPerYear: 2, months: 12 });
    expect(sim.finalValue).toBe('1102.50');
    expect(sim.withoutReinvestment.finalValue).toBe('1100.00');
    expect(sim.reinvestmentGain).toBe('2.50');
  });

  it('a mitad de período devenga lineal: anual al 12%, a los 6 meses = 1000 × (1 + 12% × 6/12)', () => {
    const sim = simulateCompoundInterest({ ...base, tna: '12', timesPerYear: 1, months: 6 });
    expect(sim.finalValue).toBe('1060.00');
    expect(sim.monthly.at(-1)?.value).toBe('1060.00');
  });

  it('interés del mes e interés acumulado con reinversión', () => {
    // 1000 → 1010 → 1020,10: el mes 2 genera 10,10 y el acumulado es 20,10.
    const sim = simulateCompoundInterest({ ...base, tna: '12', timesPerYear: 12, months: 12 });
    expect(sim.monthly[0]).toMatchObject({ monthInterest: '0.00', interest: '0.00' });
    expect(sim.monthly[2]).toMatchObject({ monthInterest: '10.10', interest: '20.10' });
  });

  it('el primer mes es igual con o sin reinversión', () => {
    const sim = simulateCompoundInterest({ ...base, tna: '12', timesPerYear: 12, months: 12 });
    expect(sim.monthly[1]).toMatchObject({ value: '1010.00', valueWithoutReinvestment: '1010.00' });
  });

  it('arma un año por cada 12 meses y el último tramo queda parcial', () => {
    // 18 meses al 12% mensual: año 1 = 1000 → 1126,83; año 2 = 1126,83 → 1196,15.
    const sim = simulateCompoundInterest({ ...base, tna: '12', timesPerYear: 12, months: 18 });
    expect(sim.years).toHaveLength(2);
    expect(sim.years[1]).toMatchObject({
      startCapital: '1126.83',
      endCapital: '1196.15',
      startDate: '2027-01-01',
      endDate: '2027-07-01',
    });
    expect(sim.monthly).toHaveLength(19);
    expect(sim.endDate).toBe('2027-07-01');
  });

  it('el último corte coincide con el valor final', () => {
    const sim = simulateCompoundInterest({ ...base, tna: '37', timesPerYear: 12, months: 24 });
    expect(sim.monthly.at(-1)?.value).toBe(sim.finalValue);
    expect(sim.monthly.at(-1)?.valueWithoutReinvestment).toBe(sim.withoutReinvestment.finalValue);
  });

  it('usa decimales exactos con montos grandes', () => {
    const sim = simulateCompoundInterest({
      currency: 'ARS',
      principal: '1000000',
      tna: '25',
      timesPerYear: 1,
      months: 12,
      startDate: '2026-01-01',
    });
    expect(sim.totalInterest).toBe('250000.00');
    expect(sim.finalValue).toBe('1250000.00');
  });

  it('suma meses calendario y ajusta días inexistentes', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addMonths('2026-11-30', 3)).toBe('2027-02-28');
    expect(addMonths('2026-01-15', 13)).toBe('2027-02-15');
  });
});
