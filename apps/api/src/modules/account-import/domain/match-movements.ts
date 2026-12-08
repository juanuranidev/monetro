import { Decimal } from 'decimal.js';
import type { AccountMovementsImportRow, TransactionType } from '@monetro/shared';

/**
 * Empareja los movimientos del Excel con los que ya están en la cuenta.
 * 1) Igual: mismo día, tipo, monto y descripción (sin mayúsculas ni tildes). Cada existente cubre uno solo.
 * 2) Modificado: mismo día y, entre los que quedan, una coincidencia única por monto; si no, por descripción.
 *    Si hay más de una posible, el movimiento se trata como faltante y se marca como ambiguo.
 * 3) Lo demás se crea.
 */

export interface ExcelMovement {
  /** AAAA-MM-DD. */
  date: string;
  description: string;
  type: TransactionType;
  amount: string;
}

export interface ExistingMovement {
  id: string;
  /** AAAA-MM-DD (día en Buenos Aires). */
  day: string;
  type: TransactionType;
  amount: string;
  description: string;
}

export interface MatchedMovement {
  row: ExcelMovement;
  status: 'create' | 'identical' | 'modified';
  existing: ExistingMovement | null;
  changes: ('description' | 'amount' | 'type')[];
  ambiguous: boolean;
}

export const normalizeDescription = (text: string) =>
  text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

const sameAmount = (a: string, b: string) => new Decimal(a).eq(b);
const sameDescription = (a: string, b: string) =>
  normalizeDescription(a) === normalizeDescription(b);

/** Un movimiento que cambió: qué campos difieren respecto del existente. */
function changesOf(row: ExcelMovement, existing: ExistingMovement) {
  const changes: MatchedMovement['changes'] = [];
  if (!sameDescription(row.description, existing.description)) changes.push('description');
  if (!sameAmount(row.amount, existing.amount)) changes.push('amount');
  if (row.type !== existing.type) changes.push('type');
  return changes;
}

export function matchMovements(
  rows: ExcelMovement[],
  existing: ExistingMovement[],
): MatchedMovement[] {
  const pool = [...existing];
  const out: (MatchedMovement | undefined)[] = rows.map(() => undefined);

  rows.forEach((row, i) => {
    const at = pool.findIndex(
      (e) =>
        e.day === row.date &&
        e.type === row.type &&
        sameAmount(e.amount, row.amount) &&
        sameDescription(e.description, row.description),
    );
    if (at < 0) return;
    out[i] = { row, status: 'identical', existing: pool[at]!, changes: [], ambiguous: false };
    pool.splice(at, 1);
  });

  rows.forEach((row, i) => {
    if (out[i]) return;
    const sameDay = pool.filter((e) => e.day === row.date);
    const byAmount = sameDay.filter((e) => e.type === row.type && sameAmount(e.amount, row.amount));
    const byDescription = sameDay.filter((e) => sameDescription(e.description, row.description));
    const pick = byAmount.length === 1 ? byAmount : byDescription.length === 1 ? byDescription : [];
    const ambiguous = pick.length === 0 && (byAmount.length > 1 || byDescription.length > 1);

    if (pick.length === 1) {
      const match = pick[0]!;
      out[i] = {
        row,
        status: 'modified',
        existing: match,
        changes: changesOf(row, match),
        ambiguous: false,
      };
      pool.splice(pool.indexOf(match), 1);
      return;
    }
    out[i] = { row, status: 'create', existing: null, changes: [], ambiguous };
  });

  return out as MatchedMovement[];
}
