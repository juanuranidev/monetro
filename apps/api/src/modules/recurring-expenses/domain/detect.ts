import type { Currency, RecurringCandidate, RecurringInterval } from '@monetro/shared';
import { Decimal } from 'decimal.js';
import { fold } from './matching.js';
import { monthIndex } from './occurrences.js';

export interface PastExpense {
  id: string;
  description: string;
  amount: string;
  currency: Currency;
  accountId: string;
  creditCardId: string | null;
  categoryId: string | null;
  /** "AAAA-MM-DD". */
  day: string;
}

export type Detected = RecurringCandidate & { transactionIds: string[] };

/** Cuánto puede variar el monto: luz y gas suben y bajan bastante. */
const TOLERANCE = new Decimal('0.35');
/** Días de diferencia entre un vencimiento y otro. */
const DAY_SLACK = 7;
/** Veces seguidas que hacen falta: con huecos entre cobros, dos coincidencias pueden ser casualidad. */
const MIN_TIMES: Partial<Record<number, number>> = { 1: 2, 2: 3, 3: 3 };

/** Sin números ni signos: "Netflix 0412" y "NETFLIX *0513" son lo mismo. */
const keyOf = (description: string) =>
  fold(description)
    .replace(/[^a-z]+/g, ' ')
    .trim();

/** El texto hasta el primer número, que es lo que se repite de un aviso a otro. */
const hintOf = (description: string) => {
  const head = description.split(/\d/)[0]!.trim();
  return (head.length >= 3 ? head : description).slice(0, 80);
};

/** Distancia entre días del mes, dando la vuelta (el 30 y el 2 están cerca). */
const dayDistance = (a: string, b: string) => {
  const d = Math.abs(Number(a.slice(8)) - Number(b.slice(8)));
  return Math.min(d, 30 - d);
};

/**
 * Qué gastos se repiten: misma descripción, cuenta, tarjeta y moneda, una vez por vencimiento, cada
 * 1, 2 o 3 meses, con monto y día parecidos, y que no hayan dejado de cobrarse.
 */
export function detectRecurring(expenses: PastExpense[], currentPeriod: string): Detected[] {
  const groups = new Map<string, PastExpense[]>();
  for (const e of expenses) {
    const key = keyOf(e.description);
    if (!key) continue;
    const id = [key, e.accountId, e.creditCardId, e.currency].join('|');
    groups.set(id, [...(groups.get(id) ?? []), e]);
  }

  const found: Detected[] = [];
  for (const group of groups.values()) {
    group.sort((a, b) => b.day.localeCompare(a.day));
    const [last, previous] = group;
    if (!last || !previous) continue;
    const month = (e: PastExpense) => monthIndex(e.day.slice(0, 7));
    const interval = month(last) - month(previous);
    const needed = MIN_TIMES[interval];
    if (!needed || monthIndex(currentPeriod) - month(last) > interval) continue;

    // La serie que termina en el último: mientras se mantengan el ritmo, el monto y el día.
    const series = [last];
    for (const e of group.slice(1)) {
      const fits =
        month(series.at(-1)!) - month(e) === interval &&
        new Decimal(e.amount).minus(last.amount).abs().lte(TOLERANCE.times(last.amount)) &&
        dayDistance(e.day, last.day) <= DAY_SLACK;
      if (!fits) break;
      series.push(e);
    }
    // Dos cobros en un mismo mes de la serie (supermercado, combustible) no es un vencimiento.
    const months = new Set(series.map(month));
    if (
      series.length < needed ||
      group.filter((e) => months.has(month(e))).length > series.length
    ) {
      continue;
    }

    found.push({
      transactionId: last.id,
      transactionIds: series.map((e) => e.id),
      name: last.description.slice(0, 80),
      amount: last.amount,
      currency: last.currency,
      accountId: last.accountId,
      creditCardId: last.creditCardId,
      categoryId: last.categoryId,
      dayOfMonth: Number(last.day.slice(8)),
      intervalMonths: interval as RecurringInterval,
      matchHint: hintOf(last.description),
      startPeriod: last.day.slice(0, 7),
      times: series.length,
    });
  }
  return found.sort((a, b) => b.times - a.times || a.name.localeCompare(b.name));
}
