import {
  type CashEvent,
  type CashEventKind,
  type CashProjection,
  type CashProjectionMonth,
  type Currency,
  daysBetweenDates,
} from '@monetro/shared';
import { Decimal } from 'decimal.js';

/** Algo que se sabe que va a pasar. `amount` con signo: positivo entra, negativo sale. */
export interface RawCashEvent {
  date: string;
  kind: CashEventKind;
  label: string;
  amount: Decimal;
}

/** "AAAA-MM-DD" corrido `n` días (son fechas de calendario, sin zona horaria). */
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Día `day` del mes `month0` (0 = enero) de `year`; si el mes no llega, el último. */
export function dayIn(year: number, month0: number, day: number) {
  const first = new Date(Date.UTC(year, month0, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(day, last));
  return first.toISOString().slice(0, 10);
}

const split = (date: string) => date.split('-').map(Number) as [number, number, number];

/** Cuándo cierra el resumen que incluye un consumo del día `day`, y cuándo vence. */
export function statementOf(day: string, closingDay: number, dueDay: number) {
  const [y, m] = split(day);
  let closing = dayIn(y, m - 1, closingDay);
  if (day > closing) closing = dayIn(y, m, closingDay);
  const [cy, cm] = split(closing);
  let due = dayIn(cy, cm - 1, dueDay);
  if (due <= closing) due = dayIn(cy, cm, dueDay);
  return { closing, due };
}

export interface CardForProjection {
  id: string;
  name: string;
  closingDay: number | null;
  dueDay: number | null;
}

/** Consumo de la tarjeta ya convertido: gasto positivo, devolución negativa. */
export interface CardCharge {
  cardId: string;
  day: string;
  amount: Decimal;
}

/**
 * Un pago por cada resumen que todavía vence (hoy o después) con lo ya consumido en su ciclo.
 * Los resúmenes con vencimiento pasado se dan por pagados. No se adivinan consumos futuros.
 */
export function cardPayments(cards: CardForProjection[], charges: CardCharge[], today: string) {
  const events: RawCashEvent[] = [];
  let withoutDates = 0;
  for (const card of cards) {
    if (card.closingDay === null || card.dueDay === null) {
      withoutDates += 1;
      continue;
    }
    const byDue = new Map<string, Decimal>();
    for (const c of charges.filter((x) => x.cardId === card.id)) {
      const { due } = statementOf(c.day, card.closingDay, card.dueDay);
      if (due >= today) byDue.set(due, (byDue.get(due) ?? new Decimal(0)).plus(c.amount));
    }
    for (const [date, total] of byDue) {
      if (total.gt(0))
        events.push({ date, kind: 'card', label: `Resumen ${card.name}`, amount: total.neg() });
    }
  }
  return { events, withoutDates };
}

/** Último día del mes que está `n` meses después del de `date` (n = 0: el mismo mes). */
export function monthEnd(date: string, n: number) {
  const [y, m] = split(date);
  return dayIn(y, m - 1 + n, 31);
}

/**
 * Saldo disponible día a día desde hoy hasta `last`. Lo que ya venció y sigue impago cuenta hoy; lo
 * que cae después de `last` no entra. Con eventos el mismo día, el orden no cambia el saldo al cierre.
 */
export function projectCash(input: {
  currency: Currency;
  today: string;
  last: string;
  startBalance: Decimal;
  events: RawCashEvent[];
  salary: CashProjection['salary'];
  noRate: number;
  cardsWithoutDates: number;
}): CashProjection {
  const { today, last, startBalance } = input;
  const horizon = daysBetweenDates(today, last);
  const events: CashEvent[] = input.events
    .map((e) => ({ ...e, date: e.date < today ? today : e.date }))
    .filter((e) => e.date <= last)
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((e) => ({ date: e.date, kind: e.kind, label: e.label, amount: e.amount.toFixed(2) }));

  const delta = new Map<string, Decimal>();
  for (const e of events) delta.set(e.date, (delta.get(e.date) ?? new Decimal(0)).plus(e.amount));

  let balance = startBalance;
  const days = Array.from({ length: horizon + 1 }, (_, i) => {
    const date = addDays(today, i);
    balance = balance.plus(delta.get(date) ?? 0);
    return { date, balance: balance.toFixed(2) };
  });

  const months: CashProjectionMonth[] = [];
  for (let from = today; from <= last;) {
    const month = from.slice(0, 7);
    const end = monthEnd(from, 0) < last ? monthEnd(from, 0) : last;
    const sum = (kinds: CashEventKind[]) =>
      events
        .filter((e) => e.date.slice(0, 7) === month && kinds.includes(e.kind))
        .reduce((s, e) => s.plus(e.amount), new Decimal(0));
    months.push({
      month,
      salary: sum(['salary']).toFixed(2),
      extras: sum(['extra']).toFixed(2),
      fixed: sum(['recurring']).neg().toFixed(2),
      other: sum(['other']).neg().toFixed(2),
      cards: sum(['card']).neg().toFixed(2),
      balance: days[daysBetweenDates(today, end)]!.balance,
    });
    from = addDays(end, 1);
  }

  const [y, m] = split(today);
  const at = (date: string) => days.find((d) => d.date === date) ?? days[days.length - 1]!;
  const lowest = days.reduce((min, d) => (new Decimal(d.balance).lt(min.balance) ? d : min));

  return {
    currency: input.currency,
    today,
    startBalance: startBalance.toFixed(2),
    days,
    months,
    events,
    endOfMonth: at(dayIn(y, m - 1, 31)),
    in30: at(addDays(today, 30)),
    in60: at(addDays(today, 60)),
    lowest,
    firstNegative: days.find((d) => new Decimal(d.balance).lt(0))?.date ?? null,
    salary: input.salary,
    skipped: { cardsWithoutDates: input.cardsWithoutDates, noRate: input.noRate },
  };
}
