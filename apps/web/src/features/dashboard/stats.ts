import type { Currency, Transaction, TransactionType } from '@monetro/shared';
import { currentMonth, toDateInput, todayInput } from '@/lib/format';

/** Solo cuenta lo confirmado y lo que no está excluido de estadísticas. */
const counts = (t: Transaction, currency: Currency) =>
  t.currency === currency && t.status === 'confirmed' && !t.excludeFromStats;

const dayOf = (t: Transaction) => Number(toDateInput(t.occurredAt).slice(8, 10));

export const daysInMonth = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(y, m, 0).getDate();
};

/** Último día con datos reales del mes: hoy si es el mes en curso, el último día si ya terminó. */
export const elapsedDays = (month: string) =>
  month === currentMonth() ? Number(todayInput().slice(8, 10)) : daysInMonth(month);

/** Total de un tipo hasta el día `untilDay` inclusive (para comparar el mismo tramo del mes). */
export function total(
  transactions: Transaction[],
  currency: Currency,
  type: TransactionType,
  untilDay = 31,
) {
  return transactions
    .filter((t) => counts(t, currency) && t.type === type && dayOf(t) <= untilDay)
    .reduce((sum, t) => sum + Number(t.amount), 0);
}

/** Acumulado diario del mes: un valor por día; `null` después de hoy para no dibujar el futuro. */
export function cumulative(
  transactions: Transaction[],
  currency: Currency,
  type: TransactionType,
  month: string,
  untilDay = daysInMonth(month),
) {
  const perDay = new Array<number>(daysInMonth(month) + 1).fill(0);
  for (const t of transactions) {
    if (counts(t, currency) && t.type === type) perDay[dayOf(t)]! += Number(t.amount);
  }
  let acc = 0;
  return perDay.slice(1).map((v, i) => (i + 1 > untilDay ? null : (acc += v)));
}

export interface CategoryShare {
  categoryId: string | null;
  amount: number;
  count: number;
}

/** Gastos agrupados por categoría, de mayor a menor. */
export function expensesByCategory(transactions: Transaction[], currency: Currency) {
  const map = new Map<string | null, CategoryShare>();
  for (const t of transactions) {
    if (!counts(t, currency) || t.type !== 'expense') continue;
    const row = map.get(t.categoryId) ?? { categoryId: t.categoryId, amount: 0, count: 0 };
    row.amount += Number(t.amount);
    row.count += 1;
    map.set(t.categoryId, row);
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount);
}
