import type { CapitalMonth, Currency, DollarRate } from '@monetro/shared';
import { sql } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import type { Db } from '../../database/database.module.js';
import type { FixedDepositsApi } from '../fixed-deposits/index.js';
import { accountBalancesByMonth } from './dashboard.queries.js';

/** Último día de "AAAA-MM" ("AAAA-MM-DD"). */
const monthEnd = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/**
 * Valor de todos los plazos fijos de cuentas no excluidas, en `currency`, a cada fecha de `dates`
 * ("AAAA-MM-DD"). Cada plazo cuenta una sola vez, aunque esté cargado en una cuenta. Un plazo fijo
 * cuenta desde su constitución hasta su cobro, valuado a la fecha (o hoy, si la fecha es futura).
 * La salida de la cuenta ya está en el saldo de la cuenta de origen, así que no hay doble conteo.
 * Un plazo en la otra moneda se convierte con la venta del dólar; sin cotización no cuenta.
 */
export async function fixedDepositsValueAt(
  db: Db,
  fixedDeposits: FixedDepositsApi,
  userId: string,
  { currency, today }: { currency: Currency; today: string },
  sell: string | null,
  dates: string[],
): Promise<Map<string, Decimal>> {
  const result = new Map<string, Decimal>(dates.map((d) => [d, new Decimal(0)]));
  if (dates.length === 0) return result;

  const includedIds = new Set(
    (
      await db.execute<{ id: string }>(sql`select id from accounts
        where user_id = ${userId} and deleted_at is null and not exclude_from_stats`)
    ).rows.map((r) => r.id),
  );

  const asOfs = dates.map((d) => (d < today ? d : today));
  const held = await fixedDeposits.heldValues(userId, [...new Set(asOfs)]);

  const toCurrency = (value: string, from: Currency) => {
    const v = new Decimal(value);
    if (from === currency) return v;
    if (sell === null) return null;
    return currency === 'USD' ? v.div(sell) : v.times(sell);
  };

  dates.forEach((date, i) => {
    const asOf = asOfs[i]!;
    const total = held
      .filter((h) => h.asOf === asOf && includedIds.has(h.accountId))
      .reduce((sum, h) => {
        const value = toCurrency(h.value, h.currency);
        return value === null ? sum : sum.plus(value);
      }, new Decimal(0));
    result.set(date, total);
  });
  return result;
}

/**
 * Capital al cierre de cada mes entre el de `from` y el de `until`, en `currency`: saldo de las
 * cuentas no excluidas más el valor de todos los plazos fijos (una vez cada uno).
 */
export async function capitalByMonth(
  db: Db,
  fixedDeposits: FixedDepositsApi,
  userId: string,
  {
    currency,
    from,
    until,
    today,
  }: { currency: Currency; from: string; until: string; today: string },
  rate: DollarRate | null,
): Promise<CapitalMonth[]> {
  const sell = rate?.sell ?? null;
  const balances = await accountBalancesByMonth(
    db,
    userId,
    currency,
    sell,
    `${from.slice(0, 7)}-01`,
    `${until.slice(0, 7)}-01`,
  );
  if (balances.length === 0) return [];

  const asOfs = balances.map((b) => (monthEnd(b.month) < today ? monthEnd(b.month) : today));
  const fixed = await fixedDepositsValueAt(
    db,
    fixedDeposits,
    userId,
    { currency, today },
    sell,
    asOfs,
  );

  return balances.map((b, i) => {
    const fixedValue = fixed.get(asOfs[i]!) ?? new Decimal(0);
    return {
      month: b.month,
      available: b.balance,
      fixedDeposits: fixedValue.toFixed(2),
      total: new Decimal(b.balance).plus(fixedValue).toFixed(2),
    };
  });
}
