import {
  type CashProjection,
  type CashProjectionQuery,
  type Currency,
  todayInBuenosAires,
} from '@monetro/shared';
import { Decimal } from 'decimal.js';
import { sql } from 'drizzle-orm';
import type { Db } from '../../database/database.module.js';
import type { RecurringExpensesApi } from '../recurring-expenses/index.js';
import {
  addDays,
  cardPayments,
  dayIn,
  monthEnd,
  projectCash,
  type RawCashEvent,
} from './cash-projection.js';

const TZ = 'America/Argentina/Buenos_Aires';
/** Los consumos más viejos ya pertenecen a resúmenes vencidos (cierre + vencimiento caben en dos meses). */
const CHARGES_LOOKBACK_DAYS = 70;

/**
 * Saldo de hoy de las cuentas (sin las excluidas) más lo que se sabe que va a pasar hasta el fin del
 * último mes pedido: recurrentes impagos, resúmenes de tarjeta y los supuestos de la
 * persona (sueldo, otros gastos, extras). Convierte con la venta del dólar; sin cotización, lo de la
 * otra moneda queda afuera y se cuenta.
 */
export async function cashProjection(
  db: Db,
  deps: { recurring: RecurringExpensesApi },
  userId: string,
  query: CashProjectionQuery,
  sell: string | null,
): Promise<CashProjection> {
  const { currency, months, salary, otherExpenses, extras, skipRecurring } = query;
  const today = todayInBuenosAires();
  const last = monthEnd(today, months - 1);
  let noRate = 0;
  const toTarget = (amount: string, from: Currency) => {
    const value = new Decimal(amount);
    if (from === currency) return value;
    if (sell === null) {
      noRate += 1;
      return null;
    }
    return currency === 'USD' ? value.div(sell) : value.times(sell);
  };

  const [accounts, cards, charges, recurring, pays] = await Promise.all([
    db.execute<{ id: string; currency: Currency; balance: string }>(sql`
      select a.id, a.currency,
             (a.initial_balance + coalesce(sum(
               case when t.type = 'income' then t.amount else -t.amount end
             ), 0))::text as balance
      from accounts a
      left join transactions t
        on t.account_id = a.id and t.deleted_at is null
       and t.status = 'confirmed' and t.credit_card_id is null
      where a.user_id = ${userId} and a.deleted_at is null and not a.exclude_from_stats
      group by a.id`),
    db.execute<{ id: string; name: string; closingDay: number | null; dueDay: number | null }>(sql`
      select c.id, c.name, c.closing_day as "closingDay", c.due_day as "dueDay"
      from credit_cards c join accounts a on a.id = c.account_id
      where c.user_id = ${userId} and c.deleted_at is null
        and a.deleted_at is null and not a.exclude_from_stats`),
    db.execute<{ cardId: string; day: string; currency: Currency; amount: string }>(sql`
      select t.credit_card_id as "cardId",
             (t.occurred_at at time zone ${TZ})::date::text as day, t.currency,
             (case when t.type = 'income' then -t.amount else t.amount end)::text as amount
      from transactions t
      where t.user_id = ${userId} and t.deleted_at is null and t.status = 'confirmed'
        and t.credit_card_id is not null
        and (t.occurred_at at time zone ${TZ})::date >= ${addDays(today, -CHARGES_LOOKBACK_DAYS)}::date`),
    deps.recurring.upcoming(userId, today, last),
    db.execute<{ day: string; amount: string }>(sql`
      select (t.occurred_at at time zone ${TZ})::date::text as day, t.amount::text as amount
      from transactions t
        join accounts a on a.id = t.account_id and a.deleted_at is null and not a.exclude_from_stats
        join categories c on c.id = t.category_id
      where t.user_id = ${userId} and t.deleted_at is null and t.status = 'confirmed'
        and t.credit_card_id is null and t.type = 'income' and t.currency = 'ARS'
        and not t.exclude_from_stats and lower(c.name) = 'salario'
        and extract(year from (t.occurred_at at time zone ${TZ})) = ${Number(today.slice(0, 4))}
      order by t.occurred_at`),
  ]);

  const included = new Set(accounts.rows.map((a) => a.id));
  let startBalance = new Decimal(0);
  for (const a of accounts.rows)
    startBalance = startBalance.plus(toTarget(a.balance, a.currency) ?? 0);

  const events: RawCashEvent[] = [];
  for (const r of recurring.filter((x) => !skipRecurring.includes(x.id))) {
    const amount = included.has(r.accountId) ? toTarget(r.amount, r.currency) : null;
    if (amount)
      events.push({ date: r.dueDate, kind: 'recurring', label: r.name, amount: amount.neg() });
  }
  // Sueldo: el promedio de los cobros del año o el que escribió la persona. Cae el día en que cobra.
  const salaryPays = pays.rows.flatMap((p) => {
    const amount = toTarget(p.amount, 'ARS');
    return amount ? [{ day: p.day, amount }] : [];
  });
  const average = salaryPays.length
    ? salaryPays.reduce((sum, p) => sum.plus(p.amount), new Decimal(0)).div(salaryPays.length)
    : null;
  const payDay = salaryPays.length
    ? Number(salaryPays[salaryPays.length - 1]!.day.slice(8, 10))
    : null;
  const monthly = salary === undefined ? average : new Decimal(salary);
  const monthsList = Array.from({ length: months }, (_, i) => {
    const [y, m] = today.split('-').map(Number) as [number, number];
    return dayIn(y, m - 1 + i, 1).slice(0, 7);
  });
  for (const month of monthsList) {
    const [y, m] = month.split('-').map(Number) as [number, number];
    const payDate = dayIn(y, m - 1, payDay ?? 1);
    // Lo de este mes que ya pasó está en el saldo de hoy.
    if (monthly?.gt(0) && payDate >= today)
      events.push({ date: payDate, kind: 'salary', label: 'Sueldo', amount: monthly });
    for (const x of extras.filter((e) => e.month === month)) {
      const amount = new Decimal(x.amount);
      if (payDate >= today) events.push({ date: payDate, kind: 'extra', label: x.label, amount });
    }
    const other = new Decimal(otherExpenses);
    if (other.gt(0)) {
      const end = monthEnd(month + '-01', 0);
      // El mes en curso se prorratea por los días que quedan.
      const share =
        month === today.slice(0, 7) ? Number(end.slice(8)) - Number(today.slice(8)) + 1 : 0;
      const amount = share ? other.times(share).div(Number(end.slice(8))) : other;
      events.push({ date: end, kind: 'other', label: 'Otros gastos', amount: amount.neg() });
    }
  }

  const converted = charges.rows.flatMap((c) => {
    const amount = toTarget(c.amount, c.currency);
    return amount ? [{ cardId: c.cardId, day: c.day, amount }] : [];
  });
  const paid = cardPayments(cards.rows, converted, today);
  events.push(...paid.events);

  return projectCash({
    currency,
    today,
    last,
    startBalance,
    events,
    salary: {
      used: (monthly ?? new Decimal(0)).toFixed(2),
      average: average?.toFixed(2) ?? null,
      count: salaryPays.length,
      day: payDay,
    },
    noRate,
    cardsWithoutDates: paid.withoutDates,
  });
}
