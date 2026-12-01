import { describe, expect, it } from 'vitest';
import { addMonths, simulateFixedDeposit } from './fixed-deposit-simulator.js';

const base = {
  currency: 'ARS' as const,
  principal: '1000',
  tna: '37',
  startDate: '2026-01-01',
};

describe('simulador de plazo fijo', () => {
  it('un plazo de 30 días a 37% TNA: 1000 × 37% × 30 / 365 = 30,41', () => {
    // 1000 × 0.37 × 30 / 365 = 30.410958904...
    const sim = simulateFixedDeposit({ ...base, termDays: 30, termCount: 1 });
    expect(sim.totalInterest).toBe('30.41');
    expect(sim.finalValue).toBe('1030.41');
    expect(sim.periods[0]).toMatchObject({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      startCapital: '1000.00',
      interest: '30.41',
      endCapital: '1030.41',
    });
  });

  it('reinvierte capital + interés en cada vencimiento', () => {
    // Plazo 1: 1000 → 1030.410958904
    // Plazo 2: 1030.410958904 × (1 + 0.37 × 30 / 365) = 1061.7467...
    const sim = simulateFixedDeposit({ ...base, termDays: 30, termCount: 2 });
    expect(sim.periods[1]?.startCapital).toBe('1030.41');
    expect(sim.periods[1]?.interest).toBe('31.34');
    expect(sim.finalValue).toBe('1061.75');
    expect(sim.totalInterest).toBe('61.75');
  });

  it('sin reinversión, cada vencimiento cobra 30,41 sobre el mismo capital', () => {
    const sim = simulateFixedDeposit({ ...base, termDays: 30, termCount: 2 });
    expect(sim.withoutReinvestment.totalInterest).toBe('60.82');
    expect(sim.withoutReinvestment.finalValue).toBe('1060.82');
    // Lo que aporta el interés del primer plazo al segundo: 1061.746751 − 1060.821918 = 0.924833.
    // Se muestra redondeado a 0.92 (la resta de los valores ya redondeados daría 0.93).
    expect(sim.reinvestmentGain).toBe('0.92');
  });

  it('devenga día a día dentro del plazo (día 31 de 60 a 37%)', () => {
    // 1000 + 1000 × 0.37 × 31 / 365 = 1031.4246...
    const sim = simulateFixedDeposit({ ...base, termDays: 60, termCount: 1 });
    const jan31 = sim.monthly.find((m) => m.date === '2026-02-01');
    expect(jan31).toMatchObject({ days: 31, value: '1031.42', interest: '31.42' });
  });

  it('arma los cortes mensuales y cierra con el vencimiento', () => {
    // 1 ene → 2 mar (60 días): cortes 1 ene, 1 feb, 1 mar, y el vencimiento 2 mar.
    const sim = simulateFixedDeposit({ ...base, termDays: 60, termCount: 1 });
    expect(sim.monthly.map((m) => m.date)).toEqual([
      '2026-01-01',
      '2026-02-01',
      '2026-03-01',
      '2026-03-02',
    ]);
    expect(sim.monthly[0]?.value).toBe('1000.00');
    expect(sim.monthly.at(-1)?.value).toBe(sim.finalValue);
  });

  it('el último corte coincide con el valor final con y sin reinversión', () => {
    const sim = simulateFixedDeposit({ ...base, termDays: 30, termCount: 3 });
    const last = sim.monthly.at(-1);
    expect(last?.date).toBe(sim.endDate);
    expect(last?.value).toBe(sim.finalValue);
    expect(last?.valueWithoutReinvestment).toBe(sim.withoutReinvestment.finalValue);
  });

  it('usa decimales exactos con montos grandes', () => {
    // 1.000.000 × 25% × 365 / 365 = 250.000 de interés en un año
    const sim = simulateFixedDeposit({
      currency: 'ARS',
      principal: '1000000',
      tna: '25',
      startDate: '2026-01-01',
      termDays: 365,
      termCount: 1,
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
