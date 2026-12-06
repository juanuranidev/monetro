import { Decimal } from 'decimal.js';
import {
  type Currency,
  type ImportRange,
  inRange,
  type StatementCurrent,
  type StatementLine,
  type StatementOperation,
  type TransactionType,
} from '@monetro/shared';
import { baseDescription } from './statement-reader.js';

/** Un movimiento de la tarjeta en Monetro, lo que hace falta para compararlo con el resumen. */
export interface ExistingCardTx {
  id: string;
  type: TransactionType;
  amount: string;
  currency: Currency;
  description: string;
  /** AAAA-MM-DD en Buenos Aires. */
  day: string;
  status: 'confirmed' | 'pending_review';
}

const norm = (s: string) =>
  baseDescription(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

const toCurrent = (t: ExistingCardTx): StatementCurrent => ({
  description: t.description,
  amount: t.amount,
  currency: t.currency,
  day: t.day,
});

const sameMoney = (a: string, b: string) => new Decimal(a).equals(new Decimal(b));

const MATCH_MARGIN_DAYS = 10;

/** AAAA-MM-DD corrido N días (sin zona horaria: son fechas de calendario). */
function shiftDays(day: string, days: number) {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Compara el resumen con los movimientos de la tarjeta que caen en su período y dice qué hacer
 * con cada uno. Nunca borra: lo que el resumen no trae se marca como pendiente (`missing`).
 *
 * Período: desde el día del primer consumo del resumen hasta su cierre. Lo anterior ya pertenece
 * a resúmenes viejos; lo posterior al cierre todavía no entró en ningún resumen.
 */
export function planStatement(
  lines: StatementLine[],
  existing: ExistingCardTx[],
  closingDate: string,
  range: ImportRange = { from: null, to: null },
): StatementOperation[] {
  const firstDay = lines.map((l) => l.occurredAt).sort()[0];
  if (!firstDay) return [];
  // Solo los consumos del período elegido se agregan o se corrigen. El período del resumen (arriba) no cambia.
  const scoped = lines.filter((l) => inRange(l.occurredAt, range));
  // Un consumo pudo quedar con fecha corrida unos días antes del primer consumo del resumen:
  // se busca desde ahí para emparejarlo, pero solo se marca como faltante lo del período.
  const matchFrom = shiftDays(firstDay, -MATCH_MARGIN_DAYS);
  const pool = existing.filter((t) => t.day >= matchFrom && t.day <= closingDate);
  const usedTx = new Set<string>();
  const usedLine = new Set<number>();
  const ops: StatementOperation[] = [];

  // Pasadas de más exacto a menos: mismo monto y día; mismo texto y monto; mismo texto y día.
  const passes: ((l: StatementLine, t: ExistingCardTx) => boolean)[] = [
    (l, t) => l.occurredAt === t.day && sameMoney(l.amount, t.amount),
    (l, t) => norm(l.description) === norm(t.description) && sameMoney(l.amount, t.amount),
    (l, t) => norm(l.description) === norm(t.description) && l.occurredAt === t.day,
  ];
  const matched = new Map<number, ExistingCardTx>();
  for (const pass of passes) {
    scoped.forEach((l, i) => {
      if (usedLine.has(i)) return;
      const t = pool.find(
        (x) => !usedTx.has(x.id) && x.type === l.type && x.currency === l.currency && pass(l, x),
      );
      if (!t) return;
      usedLine.add(i);
      usedTx.add(t.id);
      matched.set(i, t);
    });
  }

  scoped.forEach((l, i) => {
    const t = matched.get(i);
    if (!t) {
      ops.push({
        kind: 'add',
        line: l,
        transactionId: null,
        current: null,
        changes: [],
        alreadyPending: false,
      });
      return;
    }
    const changes: string[] = [];
    if (t.description !== l.description) changes.push('descripción');
    if (!sameMoney(t.amount, l.amount)) changes.push('monto');
    if (t.day !== l.occurredAt) changes.push('fecha');
    if (t.status === 'pending_review') changes.push('estado');
    ops.push({
      kind: changes.length ? 'update' : 'keep',
      line: l,
      transactionId: t.id,
      current: toCurrent(t),
      changes,
      alreadyPending: false,
    });
  });

  for (const t of pool) {
    // Un faltante se marca solo si cae dentro del período elegido.
    if (usedTx.has(t.id) || t.day < firstDay || !inRange(t.day, range)) continue;
    ops.push({
      kind: 'missing',
      line: null,
      transactionId: t.id,
      current: toCurrent(t),
      changes: [],
      alreadyPending: t.status === 'pending_review',
    });
  }
  return ops;
}
