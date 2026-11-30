import {
  CURRENCIES,
  type Currency,
  type TransactionListItem,
  type TransactionTotals,
} from '@monetro/shared';

export interface Totals {
  currency: Currency;
  income: number;
  expense: number;
  net: number;
}

/** Totales que llegan de la API (por moneda) en números para mostrarlos. */
export function toTotals(rows: TransactionTotals[]): Totals[] {
  return rows.map((t) => {
    const income = Number(t.income);
    const expense = Number(t.expense);
    return { currency: t.currency, income, expense, net: income - expense };
  });
}

/**
 * Totales por moneda de una lista ya cargada (un día, una página). Solo lo confirmado que cuenta
 * para estadísticas y lo que no es de tarjeta: lo de tarjeta se paga después, con el resumen.
 */
export function totalsByCurrency(transactions: TransactionListItem[]): Totals[] {
  return CURRENCIES.map((currency) => {
    let income = 0;
    let expense = 0;
    for (const t of transactions) {
      if (t.currency !== currency || t.status !== 'confirmed' || t.excludeFromStats) continue;
      if (t.accountExcludedFromStats) continue;
      if (t.creditCardId) continue;
      if (t.type === 'income') income += Number(t.amount);
      else expense += Number(t.amount);
    }
    return { currency, income, expense, net: income - expense };
  }).filter((t) => t.income || t.expense);
}
