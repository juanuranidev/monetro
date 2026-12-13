import type { RealSalaryData, RealSalaryQuery } from '@monetro/shared';
import { Decimal } from 'decimal.js';
import { sql } from 'drizzle-orm';
import type { Db } from '../../database/database.module.js';
import type { ExchangeRatesApi } from '../currencies/index.js';
import { followInflation, type IpcSeries } from '../inflation/index.js';

const TZ = 'America/Argentina/Buenos_Aires';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

/**
 * Cobros en pesos de una categoría (ingresos confirmados, sin tarjeta ni excluidos, mismo criterio
 * que el resto del dashboard) por mes del año, en pesos y en dólares oficial del día de cobro, contra
 * lo que habrían sido siguiendo el IPC. Un cobro sin cotización no suma a los dólares.
 */
export async function realSalary(
  db: Db,
  exchangeRates: ExchangeRatesApi,
  ipc: IpcSeries,
  userId: string,
  { year, categoryId }: RealSalaryQuery,
  now = today(),
): Promise<RealSalaryData> {
  const cy = Number(now.slice(0, 4));
  const shown = year < cy ? 12 : year === cy ? Number(now.slice(5, 7)) : 0;
  const chosen =
    categoryId ??
    (
      await db.execute<{ id: string }>(sql`select id from categories
        where user_id = ${userId} and deleted_at is null and lower(name) = 'salario'
        order by created_at, id limit 1`)
    ).rows[0]?.id ??
    null;
  const firstYear = (
    await db.execute<{ y: number }>(sql`select least(
        coalesce(min(extract(year from (t.occurred_at at time zone ${TZ})))::int, ${cy}), ${cy})::int as y
      from transactions t where t.user_id = ${userId} and t.deleted_at is null and exists (select 1 from accounts a where a.id = t.account_id and a.deleted_at is null)`)
  ).rows[0]!.y;
  const empty = {
    year,
    firstYear,
    categoryId: chosen,
    lastIpcMonth: null,
    totalArs: '0.00',
    totalUsd: '0.00',
    summary: null,
  };
  if (shown === 0 || !chosen) return { ...empty, months: [] };

  const pay = (
    await db.execute<{
      day: string;
      amount: string;
    }>(sql`select to_char((t.occurred_at at time zone ${TZ})::date, 'YYYY-MM-DD') as day,
        t.amount::text as amount
      from transactions t join accounts a on a.id = t.account_id
      where t.user_id = ${userId} and t.deleted_at is null and t.status = 'confirmed'
        and t.credit_card_id is null and t.type = 'income' and t.currency = 'ARS'
        and t.category_id = ${chosen}
        and not t.exclude_from_stats and not a.exclude_from_stats and a.deleted_at is null
        and extract(year from (t.occurred_at at time zone ${TZ})) = ${year}`)
  ).rows;
  const rates = await exchangeRates.sellRates(
    'oficial',
    pay.map((p) => p.day),
  );

  const ars = new Map<string, Decimal>();
  const usd = new Map<string, Decimal>();
  for (const p of pay) {
    const m = p.day.slice(0, 7);
    ars.set(m, (ars.get(m) ?? new Decimal(0)).plus(p.amount));
    const sell = rates.get(p.day)?.sell;
    if (sell) usd.set(m, (usd.get(m) ?? new Decimal(0)).plus(new Decimal(p.amount).div(sell)));
  }
  const monthKeys = Array.from(
    { length: shown },
    (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`,
  );
  const { points, lastIpcMonth, summary } = followInflation(
    monthKeys.map((m) => ({ month: m, paid: (ars.get(m) ?? new Decimal(0)).toFixed(2) })),
    ipc,
  );
  const sum = (m: Map<string, Decimal>) =>
    [...m.values()].reduce((a, b) => a.plus(b), new Decimal(0)).toFixed(2);
  const usdBase = summary ? usd.get(summary.from) : undefined;
  const usdEnd = summary ? usd.get(summary.to) : undefined;
  return {
    year,
    firstYear,
    categoryId: chosen,
    lastIpcMonth,
    months: points.map((p) => ({
      month: p.month,
      ars: p.paid,
      usd: usd.get(p.month)?.toFixed(2) ?? null,
      withInflation: p.withInflation,
    })),
    totalArs: sum(ars),
    totalUsd: sum(usd),
    summary: summary && {
      from: summary.from,
      to: summary.to,
      arsPct: summary.paidPct,
      usdPct: usdBase && usdEnd ? usdEnd.div(usdBase).minus(1).times(100).toFixed(1) : null,
      inflationPct: summary.inflationPct,
    },
  };
}
