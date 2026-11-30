import type { DashboardData, DashboardDay, DashboardQuery, DollarRate } from '@monetro/shared';
import { type SQL, sql } from 'drizzle-orm';
import type { Db } from '../../database/database.module.js';

const TZ = 'America/Argentina/Buenos_Aires';

const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date());

/** "AAAA-MM-DD" corrido `n` meses; si el día no existe, el último del mes (31/3 − 1 mes = 28/2). */
export function shiftMonths(date: string, n: number) {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(d, last));
  return first.toISOString().slice(0, 10);
}

/** Período anterior: el mismo tramo, corrido tantos meses como abarca el período pedido. */
export function periods(from: string, to: string, now = today()) {
  const until = to < now ? to : now;
  const month = (s: string) => Number(s.slice(0, 4)) * 12 + Number(s.slice(5, 7));
  const span = month(to) - month(from) + 1;
  return { until, prevFrom: shiftMonths(from, -span), prevUntil: shiftMonths(until, -span) };
}

/**
 * Agregaciones del dashboard, todo convertido a `currency` con la venta del dólar. Sin cotización,
 * lo que está en la otra moneda no cuenta (no hay con qué convertirlo).
 */
export async function dashboardData(
  db: Db,
  userId: string,
  { currency, from, to }: DashboardQuery,
  rate: DollarRate | null,
): Promise<DashboardData> {
  const { until, prevFrom, prevUntil } = periods(from, to);
  const sell = rate?.sell ?? null;
  const convertible = (cur: SQL) => sql`(${cur} = ${currency} or ${sell}::numeric is not null)`;
  const conv = (amount: SQL, cur: SQL) => sql`(case
    when ${cur} = ${currency} then ${amount}
    when ${currency} = 'USD' then ${amount} / ${sell}::numeric
    else ${amount} * ${sell}::numeric end)`;
  const day = sql`(t.occurred_at at time zone ${TZ})::date`;

  // Lo que cuenta para estadísticas: confirmado, sin excluir (ni el movimiento ni su cuenta) y sin
  // tarjeta: un consumo con tarjeta recién cuenta cuando se paga el resumen.
  const stat = sql`stat as (
    select t.type, t.category_id, ${day} as d, ${conv(sql`t.amount`, sql`t.currency`)} as amt
    from transactions t join accounts a on a.id = t.account_id
    where t.user_id = ${userId} and t.deleted_at is null and t.status = 'confirmed'
      and t.credit_card_id is null
      and not t.exclude_from_stats and not a.exclude_from_stats and a.deleted_at is null
      and ${convertible(sql`t.currency`)}
      and ${day} between ${prevFrom}::date and ${until}::date
  )`;

  const daysOf = async (start: string, end: string) =>
    (
      await db.execute<DashboardDay>(sql`with ${stat}
        select g.d::date::text as date,
               round(coalesce(sum(s.amt) filter (where s.type = 'income'), 0), 2)::text as income,
               round(coalesce(sum(s.amt) filter (where s.type = 'expense'), 0), 2)::text as expense,
               count(s.amt)::int as count
        from generate_series(${start}::date, ${end}::date, interval '1 day') g(d)
        left join stat s on s.d = g.d::date
        group by g.d order by g.d`)
    ).rows;

  const cur = sql`s.d between ${from}::date and ${until}::date`;
  const prev = sql`s.d between ${prevFrom}::date and ${prevUntil}::date`;
  const [days, prevDays, totals, categories, balances, cards] = await Promise.all([
    daysOf(from, until),
    daysOf(prevFrom, prevUntil),
    db.execute<DashboardData['totals']>(sql`with ${stat}
      select round(coalesce(sum(amt) filter (where type = 'income' and ${cur}), 0), 2)::text as income,
             round(coalesce(sum(amt) filter (where type = 'expense' and ${cur}), 0), 2)::text as expense,
             (count(*) filter (where ${cur}))::int as count,
             round(coalesce(sum(amt) filter (where type = 'income' and ${prev}), 0), 2)::text as "prevIncome",
             round(coalesce(sum(amt) filter (where type = 'expense' and ${prev}), 0), 2)::text as "prevExpense"
      from stat s`),
    db.execute<DashboardData['categories'][number]>(sql`with ${stat}
      select category_id as "categoryId", type, round(sum(amt), 2)::text as amount, count(*)::int as count
      from stat s where ${cur}
      group by category_id, type order by sum(amt) desc`),
    // Saldo real (como en account-balances): saldo inicial + movimientos confirmados sin tarjeta.
    db.execute<DashboardData['balances'][number]>(sql`
      with acc as (
        select id, currency, initial_balance from accounts
        where user_id = ${userId} and deleted_at is null and not exclude_from_stats
          and ${convertible(sql`currency`)}
      ), mv as (
        select ${day} as d,
               sum(case when t.type = 'income' then 1 else -1 end * ${conv(sql`t.amount`, sql`t.currency`)}) as net
        from transactions t join acc on acc.id = t.account_id
        where t.deleted_at is null and t.status = 'confirmed' and t.credit_card_id is null
        group by 1
      ), start as (
        select coalesce((select sum(${conv(sql`initial_balance`, sql`currency`)}) from acc), 0)
             + coalesce((select sum(net) from mv where d < ${from}::date), 0) as v
      )
      select g.d::date::text as date,
             round((select v from start) + sum(coalesce(mv.net, 0)) over (order by g.d), 2)::text as balance
      from generate_series(${from}::date, ${until}::date, interval '1 day') g(d)
      left join mv on mv.d = g.d::date
      order by g.d`),
    // Consumo neto (consumos − anulaciones) de cada tarjeta en el período.
    db.execute<DashboardData['cards'][number]>(sql`
      select c.id as "creditCardId",
             round(coalesce(sum(case when t.type = 'income' then -1 else 1 end
               * ${conv(sql`t.amount`, sql`t.currency`)}), 0), 2)::text as spent,
             case when ${convertible(sql`a.currency`)}
               then round(${conv(sql`c."limit"`, sql`a.currency`)}, 2)::text end as "limit"
      from credit_cards c
      join accounts a on a.id = c.account_id
      left join transactions t on t.credit_card_id = c.id and t.deleted_at is null
        and t.status = 'confirmed' and ${convertible(sql`t.currency`)}
        and ${day} between ${from}::date and ${until}::date
      where c.user_id = ${userId} and c.deleted_at is null and a.deleted_at is null
        and not a.exclude_from_stats
      group by c.id, c."limit", a.currency, c.created_at
      order by c.created_at`),
  ]);

  return {
    currency,
    rate,
    converted: rate !== null,
    from,
    to,
    until,
    prevFrom,
    prevUntil,
    totals: totals.rows[0]!,
    days,
    prevDays,
    categories: categories.rows,
    balances: balances.rows,
    cards: cards.rows,
  };
}
