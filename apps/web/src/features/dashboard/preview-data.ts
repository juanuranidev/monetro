import type {
  CardSpendingData,
  Category,
  CreditCard,
  DashboardData,
  TransactionListItem,
  TransactionPage,
  CategoryInflationData,
  RealSalaryData,
  YearlyData,
} from '@monetro/shared';
import { QueryClient } from '@tanstack/react-query';
import {
  cardSpendingQuery,
  cardsQuery,
  categoriesQuery,
  transactionsQuery,
  categoryInflationQuery,
  realSalaryQuery,
  yearlyDataQuery,
} from '@/lib/queries';
import type { CardContext } from './cards';
import { cardSpendingRange } from './range';

/**
 * Datos de ejemplo para las vistas previas del diálogo "Agregar": las cards reales se dibujan con
 * esto, sin pedir nada a la API. Son fijos (salvo las fechas, que cuelgan de hoy).
 */

const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const day = (d: Date) => d.toISOString().slice(0, 10);
const monthsBack = (d: Date, n: number) => {
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - n, 1));
  return m.toISOString().slice(0, 7);
};
const money = (n: number) => n.toFixed(4);
/** Ruido determinista: la preview es igual en cada apertura. */
const wave = (i: number, salt: number) => Math.abs(Math.sin(i * 12.9898 + salt * 78.233));

const CATEGORIES: Category[] = [
  ['Supermercado', 'cart'],
  ['Comida', 'food'],
  ['Transporte', 'bus'],
  ['Servicios', 'bulb'],
  ['Salidas', 'movie'],
  ['Salario', 'wallet'],
  ['Freelance', 'laptop'],
].map(([name, icon], i) => ({
  id: `sample-cat-${i}`,
  name: name!,
  icon: icon as Category['icon'],
  emoji: '🏷️',
  createdAt: '2026-01-01T00:00:00Z',
}));

const CARDS: CreditCard[] = [
  ['Visa', 'visa', 1500000, '4242'],
  ['Mastercard', 'mastercard', 2000000, '4242'],
].map(([name, brand, limit, lastFour], i) => ({
  id: `sample-card-${i}`,
  accountId: 'sample-account',
  name: String(name),
  brand: brand as CreditCard['brand'],
  level: 'gold',
  lastFour: String(lastFour),
  limit: money(Number(limit)),
  closingDay: 25,
  dueDay: 5,
  createdAt: '2026-01-01T00:00:00Z',
}));

function sampleDays(from: Date, count: number, scale: number) {
  return Array.from({ length: count }, (_, i) => {
    const income = i % 9 === 3 ? 180000 + wave(i, 1) * 120000 : wave(i, 2) > 0.8 ? 40000 : 0;
    const expense = wave(i, 3) > 0.15 ? (15000 + wave(i, 4) * 85000) * scale : 0;
    return {
      date: day(addDays(from, i)),
      income: money(income * scale),
      expense: money(expense),
      count: income || expense ? 1 + Math.floor(wave(i, 5) * 3) : 0,
    };
  });
}

export function sampleContext(currency: CardContext['currency'] = 'ARS'): CardContext {
  const to = new Date();
  const from = addDays(to, -29);
  const days = sampleDays(from, 30, 1);
  const prevFrom = addDays(from, -30);
  const prevDays = sampleDays(prevFrom, 30, 0.88);
  const total = (rows: typeof days, k: 'income' | 'expense') =>
    rows.reduce((s, d) => s + Number(d[k]), 0);
  let running = 1200000;
  const balances = days.map((d) => {
    running += Number(d.income) - Number(d.expense);
    return { date: d.date, balance: money(running) };
  });
  const capital = Array.from({ length: 12 }, (_, i) => {
    const available = 1800000 + i * 140000 + wave(i, 6) * 90000;
    const fixed = 1000000 + i * 90000;
    return {
      month: monthsBack(to, 11 - i),
      available: money(available),
      fixedDeposits: money(fixed),
      total: money(available + fixed),
    };
  });
  const incomeTotal = total(days, 'income');
  const expenseTotal = total(days, 'expense');
  // Cada categoría con su parte del total del período, para que los porcentajes cierren.
  const rows: DashboardData['categories'] = [
    [0, 'expense', 0.34, 12],
    [1, 'expense', 0.26, 15],
    [2, 'expense', 0.18, 9],
    [3, 'expense', 0.13, 4],
    [4, 'expense', 0.09, 3],
    [5, 'income', 0.72, 1],
    [6, 'income', 0.28, 4],
  ].map(([c, type, share, count]) => ({
    categoryId: `sample-cat-${c}`,
    type: type as 'income' | 'expense',
    amount: money(Number(share) * (type === 'income' ? incomeTotal : expenseTotal)),
    count: Number(count),
  }));
  const data: DashboardData = {
    currency,
    rate: null,
    converted: false,
    from: day(from),
    to: day(to),
    until: day(to),
    prevFrom: day(prevFrom),
    prevUntil: day(addDays(from, -1)),
    totals: {
      income: money(total(days, 'income')),
      expense: money(total(days, 'expense')),
      count: days.reduce((s, d) => s + d.count, 0),
      prevIncome: money(total(prevDays, 'income')),
      prevExpense: money(total(prevDays, 'expense')),
    },
    days,
    prevDays,
    categories: rows,
    balances,
    capital,
    cards: [
      { creditCardId: 'sample-card-0', spent: money(1170000), limit: money(1500000) },
      { creditCardId: 'sample-card-1', spent: money(640000), limit: money(2000000) },
    ],
    fixedDeposits: {
      excluded: 0,
      items: [
        ['Santander', '🏦', 'vigente', 1000000, 18, 1500000],
        ['Galicia', '🏦', 'vigente', 800000, 41, 1200000],
        ['Santander', '🏦', 'vigente', 600000, 75, 900000],
      ].map(([bankName, bankEmoji, status, principal, daysLeft, value], i) => ({
        id: `sample-fd-${i}`,
        bankName: String(bankName),
        bankEmoji: String(bankEmoji),
        label: null,
        status: status as 'vigente',
        principal: money(Number(principal)),
        value: money(Number(value)),
        interest: money(Number(value) - Number(principal)),
        maturityDate: day(addDays(to, Number(daysLeft))),
        daysLeft: Number(daysLeft),
      })),
    },
  };
  return { data, currency, vs: 'vs. período anterior', from: data.from, to: data.to };
}

function sampleTransactions(status: 'confirmed' | 'pending_review'): TransactionPage {
  const items: TransactionListItem[] = [
    ['Supermercado Día', 'expense', 48200, 0],
    ['Salario', 'income', 1500000, 1],
    ['Uber', 'expense', 6400, 2],
    ['Netflix', 'expense', 9800, 3],
    ['Restaurante', 'expense', 32000, 4],
    ['Freelance', 'income', 420000, 5],
  ].map(([description, type, amount, i]) => ({
    id: `sample-tx-${i}`,
    type: type as 'income' | 'expense',
    amount: money(Number(amount)),
    currency: 'ARS',
    description: String(description),
    occurredAt: addDays(new Date(), -Number(i)).toISOString(),
    accountId: 'sample-account',
    creditCardId: null,
    categoryId: `sample-cat-${type === 'income' ? 5 : Number(i) % 5}`,
    status,
    source: status === 'pending_review' ? 'email' : 'manual',
    excludeFromStats: false,
    transferLinkId: null,
    balanceAfter: null,
    accountExcludedFromStats: false,
    usdRate: null,
    usdRateDate: null,
    usdAmount: null,
  }));
  return { items, total: items.length, totals: [], totalsUsd: null, summed: 0 };
}

function sampleYear(currency: CardContext['currency'], year: number): YearlyData {
  return {
    currency,
    converted: false,
    year,
    firstYear: year - 1,
    categoryId: 'sample-cat-0',
    months: Array.from({ length: 12 }, (_, i) => {
      const income = 1500000 + wave(i, 7) * 500000;
      const expense = 1100000 + wave(i, 8) * 600000;
      return {
        month: `${year}-${String(i + 1).padStart(2, '0')}`,
        income: money(income),
        expense: money(expense),
        categoryIncome: money(income * 0.7),
        categoryExpense: money(expense * 0.3),
        balance: money(2800000 + i * 230000),
      };
    }),
  };
}

function sampleSalary(year: number): RealSalaryData {
  let factor = 1;
  let dollar = 1000;
  const months = Array.from({ length: 12 }, (_, i) => {
    if (i > 0) {
      factor *= 1.02;
      dollar *= 1.015;
    }
    const ars = 2000000 * (1 + wave(i, 5) * 0.08) * (1 + i * 0.025);
    return {
      month: `${year}-${String(i + 1).padStart(2, '0')}`,
      ars: money(ars),
      usd: money(ars / dollar),
      withInflation: money(2000000 * factor),
    };
  });
  return {
    year,
    firstYear: year - 1,
    categoryId: 'sample-cat-0',
    lastIpcMonth: `${year}-12`,
    months,
    totalArs: money(months.reduce((s, m) => s + Number(m.ars), 0)),
    totalUsd: money(months.reduce((s, m) => s + Number(m.usd), 0)),
    summary: {
      from: `${year}-01`,
      to: `${year}-12`,
      arsPct: '33.0',
      usdPct: '17.0',
      inflationPct: '24.3',
    },
  };
}

function sampleInflation(currency: CardContext['currency'], year: number): CategoryInflationData {
  let factor = 1;
  const months = Array.from({ length: 12 }, (_, i) => {
    if (i > 0) factor *= 1.02;
    const paid = 40000 * (1 + wave(i, 9) * 0.25) * factor;
    return {
      month: `${year}-${String(i + 1).padStart(2, '0')}`,
      paid: money(paid),
      withInflation: money(40000 * factor),
    };
  });
  return {
    currency,
    year,
    firstYear: year - 1,
    categoryId: 'sample-cat-0',
    lastIpcMonth: `${year}-12`,
    months,
    summary: { from: `${year}-01`, to: `${year}-12`, paidPct: '31.0', inflationPct: '24.3' },
  };
}

/**
 * Cliente de TanStack Query con las queries que usan las cards ya resueltas. Las keys salen de las
 * mismas funciones que usan las cards, así que si cambian los filtros hay que sumarlos acá.
 */
export function samplePreviewClient(ctx: CardContext) {
  const client = new QueryClient({
    defaultOptions: { queries: { staleTime: Infinity, retry: false, refetchOnMount: false } },
  });
  client.setQueryData(categoriesQuery.queryKey, CATEGORIES);
  client.setQueryData(cardsQuery.queryKey, CARDS);
  client.setQueryData(
    transactionsQuery({
      from: `${ctx.from}T00:00:00-03:00`,
      to: `${ctx.to}T23:59:59.999-03:00`,
      card: 'none',
      limit: 12,
    }).queryKey,
    sampleTransactions('confirmed'),
  );
  client.setQueryData(
    transactionsQuery({ status: 'pending_review', limit: 12 }).queryKey,
    sampleTransactions('pending_review'),
  );
  client.setQueryData(
    transactionsQuery({ status: 'pending_review', limit: 1 }).queryKey,
    sampleTransactions('pending_review'),
  );
  const year = Number(ctx.to.slice(0, 4));
  client.setQueryData(
    yearlyDataQuery({ currency: ctx.currency, year, categoryId: undefined, convert: 'false' })
      .queryKey,
    sampleYear(ctx.currency, year),
  );
  client.setQueryData(
    categoryInflationQuery({ currency: ctx.currency, year, categoryId: undefined }).queryKey,
    sampleInflation(ctx.currency, year),
  );
  client.setQueryData(
    realSalaryQuery({ year, categoryId: undefined }).queryKey,
    sampleSalary(year),
  );
  const range = cardSpendingRange(ctx);
  client.setQueryData(
    cardSpendingQuery({ currency: ctx.currency, convert: 'false', ...range }).queryKey,
    sampleCardSpending(ctx.currency, range),
  );
  return client;
}

function sampleCardSpending(
  currency: CardContext['currency'],
  { from, to }: { from: string; to: string },
): CardSpendingData {
  const monthNumber = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
  const span = monthNumber(to) - monthNumber(from);
  const end = new Date(`${to}-01T00:00:00Z`);
  const months = Array.from({ length: span + 1 }, (_, i) => {
    const month = monthsBack(end, span - i);
    return { month, spent: money(900000 + wave(i, 9) * 700000) };
  });
  const categories = [0, 1, 2, 3].map((c) => ({
    categoryId: `sample-cat-${c}`,
    amount: money((1 + wave(c, 10)) * 400000),
    count: 3 + c,
  }));
  return { currency, converted: false, from, to, months, categories };
}
