import { Decimal } from 'decimal.js';
import { type Currency, type StatementLine, todayInBuenosAires } from '@monetro/shared';
import { DomainError } from '../../../common/domain-error.js';

/** Lo que trae un resumen, ya leído. Nombre, documento y número completo no se guardan. */
export interface ReadStatement {
  brand: string;
  lastFour: string;
  closingDate: string;
  dueDate: string;
  /** Fila "Total de Visa…" en pesos: solo consumos, sin impuestos ni bonificaciones. */
  cardTotalPesos: string;
  /** Suma de los consumos leídos en pesos. Tiene que dar igual que `cardTotalPesos`. */
  readTotalPesos: string;
  totalPayable: string;
  /** Consumos, anulaciones, bonificaciones e impuestos de la tarjeta. */
  lines: StatementLine[];
  /** Pagos hechos desde la cuenta en el período ("Su pago en pesos"). */
  payments: { amount: string; occurredAt: string }[];
}

type Cell = unknown;
type Row = Cell[];

const text = (v: Cell) =>
  typeof v === 'string' || typeof v === 'number' ? String(v).trim().replace(/\s+/g, ' ') : '';

/** "15/11/2026" → "2026-11-15". Acepta también una fecha ya convertida por la lectura del archivo. */
export function parseStatementDate(v: Cell): string | null {
  if (v instanceof Date) return todayInBuenosAires(v);
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text(v));
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/** "-$ 1.234,56" / "U$S 9,99" → valor con signo y moneda. Null si la celda está vacía. */
export function parseStatementMoney(v: Cell): { value: Decimal; currency: Currency } | null {
  if (typeof v === 'number') return { value: new Decimal(v), currency: 'ARS' };
  const s = text(v);
  if (!s) return null;
  const negative = /^-|-\s*\$|-\s*U\$S/.test(s);
  const normal = s
    .replace(/[^0-9,.]/g, '')
    .replace(/\./g, '')
    .replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normal)) return null;
  const value = new Decimal(normal);
  return { value: negative ? value.neg() : value, currency: s.includes('U$S') ? 'USD' : 'ARS' };
}

/** Descripción sin el sufijo de cuota: "Librería (cuota 2 de 3)" → "Librería". */
export const baseDescription = (desc: string) =>
  desc.replace(/\s*\(?\s*cuota\s+\d+\s+de\s+\d+\s*\)?\s*$/i, '').trim();

function findLabelValue(rows: Row[], label: string): Cell {
  for (let i = 0; i < rows.length; i++) {
    const col = (rows[i] ?? []).findIndex((c) => text(c) === label);
    if (col >= 0) return rows[i + 1]?.[col];
  }
  return undefined;
}

/**
 * Lee el resumen de tarjeta del banco (Excel). Las secciones se ubican por su título, no por la
 * posición de la fila: un resumen con más o menos consumos se lee igual.
 */
export function readStatement(rows: Row[]): ReadStatement {
  const closingDate = parseStatementDate(findLabelValue(rows, 'Fecha de cierre'));
  const dueDate = parseStatementDate(findLabelValue(rows, 'Fecha de vencimiento'));
  if (!closingDate || !dueDate) {
    throw new DomainError(
      'VALIDATION_ERROR',
      'No encontré las fechas de cierre y vencimiento del resumen',
    );
  }
  const all = rows.flatMap((r) => (r ?? []).map(text));
  const card = all.map((t) => /terminada en (\d{4})/i.exec(t)).find(Boolean);
  const brand = all.map((t) => /\b(visa|mastercard|amex|cabal|naranja)\b/i.exec(t)).find(Boolean);
  if (!card || !brand) {
    throw new DomainError(
      'VALIDATION_ERROR',
      'No encontré la marca y los últimos 4 de la tarjeta en el resumen',
    );
  }
  const totalPayable = parseStatementMoney(findLabelValue(rows, 'Total a pagar'));

  const lines: StatementLine[] = [];
  const payments: { amount: string; occurredAt: string }[] = [];
  let cardTotalPesos: string | null = null;
  let readTotal = new Decimal(0);
  let section: 'none' | 'pagos' | 'movs' | 'otros' = 'none';
  let lastDate = closingDate;

  for (const row of rows) {
    const a = text(row[0]);
    if (a === 'Pago de tarjeta y devoluciones') section = 'pagos';
    else if (a.startsWith('Tarjeta de ')) section = 'movs';
    else if (a.startsWith('Total de ')) {
      section = 'none';
      cardTotalPesos = (parseStatementMoney(row[4])?.value ?? new Decimal(0)).toFixed(2);
    } else if (a === 'Otros conceptos') section = 'otros';
    else if (a.startsWith('Aviso')) section = 'none';
    if (section === 'none') continue;

    if (section === 'otros') {
      const money = parseStatementMoney(row[1]);
      if (!a || a === 'Descripción' || !money) continue;
      lines.push({
        type: money.value.isNegative() ? 'income' : 'expense',
        amount: money.value.abs().toFixed(2),
        currency: 'ARS',
        description: a,
        occurredAt: closingDate,
      });
      continue;
    }

    // Encabezado de cada sección ("Fecha | Descripción | …").
    if (a === 'Fecha' || text(row[1]) === 'Descripción') continue;
    const date = parseStatementDate(row[0]);
    // La fecha viene solo en la primera línea de cada día: el resto hereda la anterior.
    if (date) lastDate = date;
    const desc = text(row[1]);
    if (!desc || /^Saldo/i.test(desc)) continue;
    const money = parseStatementMoney(row[4]) ?? parseStatementMoney(row[5]);
    if (!money) continue;
    const amount = money.value.abs().toFixed(2);

    if (section === 'pagos' && /^Su pago/i.test(desc)) {
      if (money.currency === 'ARS') payments.push({ amount, occurredAt: lastDate });
      continue;
    }
    const cuota = text(row[2]);
    const description = /^\d+ de \d+$/.test(cuota) ? `${desc} (cuota ${cuota})` : desc;
    if (section === 'movs' && money.currency === 'ARS') {
      readTotal = readTotal.plus(money.value);
    }
    lines.push({
      type: money.value.isNegative() ? 'income' : 'expense',
      amount,
      currency: money.currency,
      description,
      occurredAt: lastDate,
    });
  }

  if (cardTotalPesos === null) {
    throw new DomainError('VALIDATION_ERROR', 'No encontré la fila de total de la tarjeta');
  }
  return {
    brand: brand[1]!.toLowerCase(),
    lastFour: card[1]!,
    closingDate,
    dueDate,
    cardTotalPesos,
    readTotalPesos: readTotal.toFixed(2),
    totalPayable: totalPayable?.value.toFixed(2) ?? '0.00',
    lines,
    payments,
  };
}
