import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/domain-error.js';
import { isFundMovement, isOwnTransfer, readSantanderMovements } from './santander-movements.js';

// Hoja inventada con el mismo diseño que el Excel de Santander.
const SHEET = [
  [null, null, null, null, null, null, null, null],
  [null, 'Cuenta única', '000-123456/7', null, null, null, null, null],
  [null, 'Moneda', 'Pesos', null, null, null, null, null],
  [null, 'Últimos movimientos', null, null, null, null, null, null],
  [
    null,
    'Fecha',
    'Sucursal origen',
    'Descripción',
    'Referencia',
    'Caja de Ahorro',
    'Cuenta Corriente',
    'Saldo',
  ],
  [
    null,
    '25/11/2026',
    '001 - CENTRAL',
    'Transferencia recibida de prueba',
    '12345678',
    1500.5,
    null,
    9000,
  ],
  [
    null,
    '24/11/2026',
    '001 - CENTRAL',
    'Envio de dinero de prueba',
    '12345679',
    -300,
    null,
    7499.5,
  ],
  [null, '', '', '', '', null, null, null],
];

describe('readSantanderMovements', () => {
  it('lee número de cuenta y movimientos con signo', () => {
    const out = readSantanderMovements(SHEET);
    expect(out.accountNumber).toBe('000-123456/7');
    expect(out.movements).toEqual([
      {
        date: '2026-11-25',
        description: 'Transferencia recibida de prueba',
        type: 'income',
        amount: '1500.5000',
      },
      {
        date: '2026-11-24',
        description: 'Envio de dinero de prueba',
        type: 'expense',
        amount: '300.0000',
      },
    ]);
  });

  it('lee montos en texto con punto decimal, con coma argentina y celdas numéricas', () => {
    // Datos inventados. El Excel real guarda los montos como texto "999999.99" (punto decimal).
    const amounts: [unknown, string, 'income' | 'expense'][] = [
      ['500000.00', '500000.0000', 'income'],
      ['-50000.00', '50000.0000', 'expense'],
      ['500.000,00', '500000.0000', 'income'],
      ['50.000,00', '50000.0000', 'income'],
      ['1.234.567,89', '1234567.8900', 'income'],
      ['-1234567.89', '1234567.8900', 'expense'],
      [500000, '500000.0000', 'income'],
      [-1234.5, '1234.5000', 'expense'],
    ];
    const rows = amounts.map(([amount], i) => [
      null,
      '25/11/2026',
      '',
      `Mov ${i}`,
      '',
      amount,
      null,
      null,
    ]);
    const sheet = [
      [null, null, null, null, null, null, null, null],
      [
        null,
        'Fecha',
        'Sucursal origen',
        'Descripción',
        'Referencia',
        'Caja de Ahorro',
        'Cuenta Corriente',
        'Saldo',
      ],
      ...rows,
    ];
    const out = readSantanderMovements(sheet).movements;
    expect(out.map((m) => [m.amount, m.type])).toEqual(
      amounts.map(([, amount, type]) => [amount, type]),
    );
  });

  it('rechaza una planilla sin encabezado de movimientos', () => {
    expect(() => readSantanderMovements([[null, 'Hola']])).toThrow(DomainError);
  });

  it('lee la moneda del encabezado: pesos, dólares, y rechaza otra', () => {
    const withCurrency = (value: string) =>
      SHEET.map((r) =>
        r[2] === 'Pesos' ? [null, 'Moneda', value, null, null, null, null, null] : r,
      );
    expect(readSantanderMovements(SHEET).currency).toBe('ARS');
    expect(readSantanderMovements(withCurrency('Dólares')).currency).toBe('USD');
    expect(() => readSantanderMovements(withCurrency('Euros'))).toThrow(DomainError);
  });

  it('rechaza una fila con monto vacío', () => {
    const broken = SHEET.map((r) =>
      r[3] === 'Envio de dinero de prueba'
        ? [null, '24/11/2026', '', 'Envio', '', null, null, null]
        : r,
    );
    expect(() => readSantanderMovements(broken)).toThrow(DomainError);
  });
});

describe('isOwnTransfer', () => {
  it('reconoce los envíos a una cuenta de Mercado Pago propia y las entradas de mismo titular', () => {
    expect(
      isOwnTransfer('Envio de dinero A su cta. mercado pago 0000000000000000000000 00000000000'),
    ).toBe(true);
    expect(
      isOwnTransfer(
        'Transf recibida cvu mismo titular De titular ejemplo / mercado pago /00000000000',
      ),
    ).toBe(true);
  });

  it('no marca transferencias a terceros ni otros movimientos', () => {
    expect(isOwnTransfer('Transferencia no gravada A tercero ejemplo / - var / 00000000000')).toBe(
      false,
    );
    expect(isOwnTransfer('Alquiler')).toBe(false);
    expect(isOwnTransfer('Transferencia enviada')).toBe(false);
  });
});

describe('isFundMovement', () => {
  it('reconoce rescates y suscripciones de fondos comunes, sin importar mayúsculas ni tildes', () => {
    expect(isFundMovement('Rescate fondos comunes inversion')).toBe(true);
    expect(isFundMovement('Suscripcion fondos comunes invers Inversion en super ahorro plus')).toBe(
      true,
    );
    expect(isFundMovement('Fondos Comunes de Inversión')).toBe(true);
  });

  it('no marca otros movimientos', () => {
    expect(isFundMovement('Plazo fijo (TNA 25.0000%)')).toBe(false);
    expect(isFundMovement('Liquidacion/vto pzo fijo o interes')).toBe(false);
    expect(isFundMovement('Alquiler')).toBe(false);
  });
});
