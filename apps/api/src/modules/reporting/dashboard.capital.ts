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
 * Capital al cierre de cada mes entre el de `from` y el de `until`, en `currency`: saldo de las
 * cuentas no excluidas más el valor de los plazos fijos de esas cuentas. Un plazo fijo cuenta desde
 * su constitución hasta su cobro, valuado al cierre del mes (o hoy, si el mes sigue abierto). Como
 * la salida de la cuenta ya está en el saldo, no hay doble conteo.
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

  const includedIds = new Set(
    (
      await db.execute<{ id: string }>(sql`select id from accounts
        where user_id = ${userId} and deleted_at is null and not exclude_from_stats`)
    ).rows.map((r) => r.id),
  );

  const asOfs = balances.map((b) => (monthEnd(b.month) < today ? monthEnd(b.month) : today));
  const held = await fixedDeposits.heldValues(userId, asOfs);

  // Un plazo fijo en la otra moneda se convierte con la misma venta; sin cotización no cuenta.
  const toCurrency = (value: string, from: Currency) => {
    const v = new Decimal(value);
    if (from === currency) return v;
    if (sell === null) return null;
    return currency === 'USD' ? v.div(sell) : v.times(sell);
  };

  return balances.map((b, i) => {
    const asOf = asOfs[i]!;
    const fixed = held
      .filter((h) => h.asOf === asOf && includedIds.has(h.accountId))
      .reduce((sum, h) => {
        const value = toCurrency(h.value, h.currency);
        return value === null ? sum : sum.plus(value);
      }, new Decimal(0));
    return {
      month: b.month,
      available: b.balance,
      fixedDeposits: fixed.toFixed(2),
      total: new Decimal(b.balance).plus(fixed).toFixed(2),
    };
  });
}
