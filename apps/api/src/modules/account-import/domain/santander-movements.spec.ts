import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/domain-error.js';
import { readSantanderMovements } from './santander-movements.js';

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

  it('rechaza una planilla sin encabezado de movimientos', () => {
    expect(() => readSantanderMovements([[null, 'Hola']])).toThrow(DomainError);
  });

  it('rechaza cuentas que no son en pesos', () => {
    const dollars = SHEET.map((r) =>
      r[2] === 'Pesos' ? [null, 'Moneda', 'Dólares', null, null, null, null, null] : r,
    );
    expect(() => readSantanderMovements(dollars)).toThrow(DomainError);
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
