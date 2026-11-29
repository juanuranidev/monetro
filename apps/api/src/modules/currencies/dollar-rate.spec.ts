import { parseAmbitoRate } from './dollar-rate.js';

describe('parseAmbitoRate', () => {
  it('lee montos con coma decimal y punto de miles', () => {
    expect(
      parseAmbitoRate({ compra: '1.575,00', venta: '1625,5', fecha: '27/11/2026 - 18:55' }),
    ).toEqual({ buy: '1575.00', sell: '1625.5', publishedAt: '2026-11-27T21:55:00.000Z' });
  });

  it('rechaza una respuesta rota', () => {
    expect(() => parseAmbitoRate({ compra: '-', venta: '', fecha: 'hoy' })).toThrow();
  });
});
