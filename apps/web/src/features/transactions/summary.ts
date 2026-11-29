import { CURRENCIES, type Currency, type Transaction } from '@monetro/shared';

export interface Totals {
  currency: Currency;
  income: number;
  expense: number;
  net: number;
}

/**
 * Totales por moneda de movimientos confirmados que cuentan para estadísticas.
 * Suma en number: alcanza para mostrar resúmenes; los saldos exactos los calcula la API.
 */
export function totalsByCurrency(transactions: Transaction[]): Totals[] {
  return CURRENCIES.map((currency) => {
    let income = 0;
    let expense = 0;
    for (const t of transactions) {
      if (t.currency !== currency || t.status !== 'confirmed' || t.excludeFromStats) continue;
      if (t.type === 'income') income += Number(t.amount);
      else expense += Number(t.amount);
    }
    return { currency, income, expense, net: income - expense };
  }).filter((t) => t.income || t.expense);
}
