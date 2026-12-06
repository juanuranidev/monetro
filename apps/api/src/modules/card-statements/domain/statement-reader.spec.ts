import { fileURLToPath } from 'node:url';
import readXlsxFile from 'read-excel-file/node';
import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/domain-error.js';
import { parseStatementMoney, readStatement } from './statement-reader.js';

const fixture = fileURLToPath(new URL('../fixtures/resumen-visa-4242.xlsx', import.meta.url));

async function rowsOf(path: string) {
  const sheets = (await readXlsxFile(path)) as unknown as { data: unknown[][] }[];
  return sheets[0]!.data;
}

describe('lectura del resumen Excel', () => {
  it('lee cierre, vencimiento, tarjeta y totales del resumen de ejemplo', async () => {
    const read = readStatement(await rowsOf(fixture));
    expect(read).toMatchObject({
      brand: 'visa',
      lastFour: '4242',
      closingDate: '2026-11-15',
      dueDate: '2026-11-25',
      cardTotalPesos: '83680.17',
      readTotalPesos: '83680.17',
      totalPayable: '85174.99',
    });
  });

  it('separa consumos, anulaciones, bonificaciones e impuestos con su moneda y fecha', async () => {
    const { lines } = readStatement(await rowsOf(fixture));
    expect(lines).toEqual([
      {
        type: 'income',
        amount: '1500.00',
        currency: 'ARS',
        description: 'Bonif promo',
        occurredAt: '2026-10-14',
      },
      {
        type: 'expense',
        amount: '45000.00',
        currency: 'ARS',
        description: 'Merpago*tiendauno (cuota 3 de 6)',
        occurredAt: '2026-10-16',
      },
      {
        type: 'expense',
        amount: '12345.67',
        currency: 'ARS',
        description: 'Pedidosya*market',
        occurredAt: '2026-10-18',
      },
      // Sin fecha en la celda: hereda la del consumo anterior.
      {
        type: 'expense',
        amount: '1234.00',
        currency: 'ARS',
        description: 'Dlo*pedidosya propina',
        occurredAt: '2026-10-18',
      },
      {
        type: 'expense',
        amount: '9.99',
        currency: 'USD',
        description: 'Apple.com/bill',
        occurredAt: '2026-10-20',
      },
      {
        type: 'expense',
        amount: '8900.50',
        currency: 'ARS',
        description: 'Supermercado Ejemplo',
        occurredAt: '2026-10-22',
      },
      {
        type: 'expense',
        amount: '4200.00',
        currency: 'ARS',
        description: 'Uber trip',
        occurredAt: '2026-11-02',
      },
      {
        type: 'income',
        amount: '3000.00',
        currency: 'ARS',
        description: 'Anulacion Tienda Ejemplo',
        occurredAt: '2026-11-02',
      },
      {
        type: 'expense',
        amount: '15000.00',
        currency: 'ARS',
        description: 'Libreria Ejemplo (cuota 2 de 3)',
        occurredAt: '2026-11-10',
      },
      {
        type: 'expense',
        amount: '1234.56',
        currency: 'ARS',
        description: 'Impuesto de sellos $',
        occurredAt: '2026-11-15',
      },
      {
        type: 'expense',
        amount: '259.26',
        currency: 'ARS',
        description: 'Iva rg 0000 21%( 1.234,56)',
        occurredAt: '2026-11-15',
      },
    ]);
  });

  it('toma el pago desde la cuenta y no lo cuenta como consumo', async () => {
    const read = readStatement(await rowsOf(fixture));
    expect(read.payments).toEqual([{ amount: '150000.00', occurredAt: '2026-10-10' }]);
    expect(read.lines.some((l) => l.description.startsWith('Su pago'))).toBe(false);
  });

  it('rechaza un archivo sin fechas de cierre', () => {
    expect(() => readStatement([['Movimientos del resumen']])).toThrow(DomainError);
  });
});

describe('importes del resumen', () => {
  it.each([
    ['$ 1.234,56', '1234.56', 'ARS'],
    ['-$ 150.000,00', '-150000', 'ARS'],
    ['U$S 9,99', '9.99', 'USD'],
    ['-U$S 9,99', '-9.99', 'USD'],
  ])('%s', (raw, value, currency) => {
    const money = parseStatementMoney(raw);
    expect(money?.value.toString()).toBe(value);
    expect(money?.currency).toBe(currency);
  });

  it('una celda vacía no es un importe', () => {
    expect(parseStatementMoney('')).toBeNull();
    expect(parseStatementMoney(null)).toBeNull();
  });
});
