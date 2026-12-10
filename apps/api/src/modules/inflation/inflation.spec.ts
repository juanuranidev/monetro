import { followInflation, parseIpcResponse } from './inflation.js';

const series = { '2026-02': '10', '2026-03': '10', '2026-04': '5' };
const months = (paid: string[]) => paid.map((p, i) => ({ month: `2026-0${i + 1}`, paid: p }));

describe('parseIpcResponse', () => {
  it('toma la variación de cada mes', () => {
    expect(parseIpcResponse([{ fecha: '2026-10-31', valor: 2.2 }])).toEqual({ '2026-10': '2.2' });
  });

  it('rechaza una respuesta rota o vacía', () => {
    expect(() => parseIpcResponse({})).toThrow();
    expect(() => parseIpcResponse([])).toThrow();
    expect(() => parseIpcResponse([{ fecha: 'hoy', valor: 1 }])).toThrow();
  });
});

describe('followInflation', () => {
  it('arranca en el primer mes con pago y acumula el IPC', () => {
    const { points, summary } = followInflation(months(['100', '110', '125']), series);
    expect(points.map((p) => p.withInflation)).toEqual(['100.00', '110.00', '121.00']);
    expect(summary).toEqual({
      from: '2026-01',
      to: '2026-03',
      paidPct: '25.0',
      inflationPct: '21.0',
    });
  });

  it('un mes sin pago queda en null y la base se corre al primero con pago', () => {
    const { points, summary } = followInflation(months(['0', '100', '0', '120']), series);
    expect(points.map((p) => p.paid)).toEqual([null, '100', null, '120']);
    expect(points.map((p) => p.withInflation)).toEqual([null, '100.00', '110.00', '115.50']);
    expect(summary?.from).toBe('2026-02');
    expect(summary?.to).toBe('2026-04');
  });

  it('sin IPC publicado el mes no se compara', () => {
    const { points, lastIpcMonth, summary } = followInflation(
      months(['100', '110', '120', '130', '140']),
      series,
    );
    expect(lastIpcMonth).toBe('2026-04');
    expect(points[4]?.withInflation).toBeNull();
    expect(summary?.to).toBe('2026-04');
  });

  it('sin dos meses con pago no hay resumen', () => {
    expect(followInflation(months(['0', '100']), series).summary).toBeNull();
    expect(followInflation(months(['0', '0']), series).points[0]?.withInflation).toBeNull();
  });
});
