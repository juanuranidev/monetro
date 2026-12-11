import { flagAmbiguous, hasTransferKeyword, normalizeText } from './transfer-match.js';

describe('emparejado de transferencias', () => {
  it('normaliza tildes, mayúsculas y signos', () => {
    expect(normalizeText('Transf. Recibida  De JUAN')).toBe('transf recibida de juan');
    expect(normalizeText('Envío de dinero')).toBe('envio de dinero');
  });

  it('reconoce las palabras clave en descripciones de Santander y Mercado Pago', () => {
    const keywords = ['transferencia', 'envio de dinero', 'transf recibida', 'debin'];
    expect(hasTransferKeyword('Debito debin id debin wgrxje', keywords)).toBe(true);
    expect(hasTransferKeyword('Movimiento por transferencia bancaria', keywords)).toBe(true);
    expect(hasTransferKeyword('Transf. recibida De juan', keywords)).toBe(true);
    expect(hasTransferKeyword('Alquiler noviembre', keywords)).toBe(false);
    expect(hasTransferKeyword('Cualquier cosa', [''])).toBe(false);
  });

  it('marca ambiguo el par que comparte una pata con otro', () => {
    const [a, b, c] = [
      { income: { id: 'i1' }, expense: { id: 'e1' } },
      { income: { id: 'i2' }, expense: { id: 'e1' } },
      { income: { id: 'i3' }, expense: { id: 'e3' } },
    ];
    expect(flagAmbiguous([a, b, c], (leg) => leg.id).map((p) => p.ambiguous)).toEqual([
      true,
      true,
      false,
    ]);
  });
});
