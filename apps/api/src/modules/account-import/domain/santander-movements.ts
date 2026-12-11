import type { Currency } from '@monetro/shared';
import { Decimal } from 'decimal.js';
import { DomainError } from '../../../common/domain-error.js';

/**
 * Excel "Últimos movimientos" de Santander. Encabezado en alguna fila: Fecha, Descripción y la columna
 * de la cuenta ("Caja de Ahorro" o "Cuenta Corriente"). Los montos vienen con signo: negativo sale.
 */

export interface MovementRow {
  /** AAAA-MM-DD. */
  date: string;
  description: string;
  type: 'income' | 'expense';
  /** Positivo. */
  amount: string;
}

export interface ReadMovements {
  /** Número de cuenta tal cual viene en el encabezado ("999-999999/9"), para cruzarlo con el resumen. */
  accountNumber: string | null;
  /** Moneda del encabezado "Moneda" (sin encabezado, pesos). */
  currency: Currency;
  movements: MovementRow[];
}

type Cell = unknown;

const NOT_MOVEMENTS = 'No reconozco este Excel como movimientos de Santander. No se creó nada.';

const text = (v: Cell) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const fold = (v: Cell) => text(v).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** "25/11/2026" → "2026-11-25". */
export function excelDate(v: Cell): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text(v));
  if (!m) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
}

/**
 * Monto con signo: número del Excel, o texto. El Excel de Santander guarda texto con punto decimal
 * ("-999999.99"); también se acepta formato argentino ("-1.234.567,89") y miles con punto ("1.500").
 * Null si la celda está vacía o no es un monto.
 */
function excelAmount(v: Cell): Decimal | null {
  if (typeof v === 'number') return new Decimal(v);
  const s = text(v);
  if (!s) return null;
  const negative = s.startsWith('-');
  const body = s.replace(/[^0-9,.]/g, '');
  let normal: string;
  if (body.includes(',')) normal = body.replace(/\./g, '').replace(',', '.');
  else if (/^\d+\.\d+$/.test(body)) normal = body;
  else if (/^\d{1,3}(\.\d{3})+$/.test(body)) normal = body.replace(/\./g, '');
  else normal = body;
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const value = new Decimal(normal);
  return negative ? value.neg() : value;
}

export function readSantanderMovements(rows: Cell[][]): ReadMovements {
  const header = rows.findIndex((r) => {
    const names = (r ?? []).map(fold);
    return (
      names.includes('fecha') &&
      names.includes('descripcion') &&
      names.some((n) => n.startsWith('caja de ahorro') || n.startsWith('cuenta corriente'))
    );
  });
  if (header < 0) throw new DomainError('VALIDATION_ERROR', NOT_MOVEMENTS);

  const names = (rows[header] ?? []).map(fold);
  const dateCol = names.indexOf('fecha');
  const descCol = names.indexOf('descripcion');
  const amountCol = names.findIndex((n) => n.startsWith('caja de ahorro'));
  const altAmountCol = names.findIndex((n) => n.startsWith('cuenta corriente'));

  const accountNumber =
    rows
      .slice(0, header)
      .map((r) => r.map(text).join(' '))
      .map((line) => /Cuenta\s+[úu]nica\s+(\d{3}-\d{6}\/\d)/i.exec(line)?.[1])
      .find((x) => x) ?? null;

  // Encabezado "Moneda | Pesos" o "Moneda | Dólares". La cuenta donde se carga tiene que tener la misma.
  const head = rows
    .slice(0, header)
    .flatMap((r) => (r ?? []).map((c, i, all) => [fold(c), fold(all[i + 1])]));
  const rawCurrency = head.find(([label]) => label === 'moneda')?.[1];
  const currency: Currency | null =
    rawCurrency === undefined || rawCurrency === 'pesos'
      ? 'ARS'
      : rawCurrency === 'dolares'
        ? 'USD'
        : null;
  if (!currency) {
    throw new DomainError(
      'VALIDATION_ERROR',
      'Solo se importan cuentas en pesos o en dólares. No se creó nada.',
    );
  }

  const movements: MovementRow[] = [];
  for (const row of rows.slice(header + 1)) {
    const date = excelDate(row[dateCol]);
    const description = text(row[descCol]);
    if (!date && !description) continue; // fila vacía
    const raw = excelAmount(row[amountCol] ?? null) ?? excelAmount(row[altAmountCol] ?? null);
    if (!date || !description || !raw || raw.isZero()) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Hay movimientos que no puedo leer en el Excel. No se creó nada.',
      );
    }
    movements.push({
      date,
      description,
      type: raw.isNeg() ? 'expense' : 'income',
      amount: raw.abs().toFixed(4),
    });
  }
  return { accountNumber, currency, movements };
}

/**
 * Transferencias entre cuentas propias, según el texto que pone Santander: el envío a una cuenta
 * de Mercado Pago propia y la entrada de una cuenta de mismo titular. No cuentan en estadísticas.
 */
export function isOwnTransfer(description: string): boolean {
  const d = fold(description);
  return d.startsWith('envio de dinero a su cta') || d.includes('cvu mismo titular');
}

/**
 * Rescates y suscripciones de fondos comunes. No cuentan en estadísticas: su saldo lo suma el total
 * de inversiones, igual que los plazos fijos.
 */
export function isFundMovement(description: string): boolean {
  return fold(description).includes('fondos comunes');
}

/**
 * Movimientos que no cuentan en estadísticas al importarse: fondos comunes y envíos a una cuenta propia.
 * Las entradas por transferencia no están acá: se excluyen al vincularse con su pata.
 */
export function excludedFromStats(m: Pick<MovementRow, 'type' | 'description'>): boolean {
  return isFundMovement(m.description) || (m.type === 'expense' && isOwnTransfer(m.description));
}
