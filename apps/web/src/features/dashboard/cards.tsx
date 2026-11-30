/*
 * Cards del dashboard. Cada una responde una pregunta; los números salen de GET /reporting/dashboard,
 * ya convertidos a la moneda del filtro. Comparación: mismo tramo del período anterior.
 */
import {
  type Currency,
  DASHBOARD_CARDS,
  type DashboardCardKey,
  type DashboardData,
  type TransactionType,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CheckCheck } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, XAxis, YAxis } from 'recharts';
import { Delta } from '@/components/delta';
import { Money } from '@/components/money';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatMoney, formatShortDate } from '@/lib/format';
import { cardsQuery, categoriesQuery, transactionsQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';

export interface CardContext {
  data: DashboardData | undefined;
  currency: Currency;
  /** Etiqueta de la comparación ("vs oct"). */
  vs: string;
  from: string;
  to: string;
}

const compact = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 });
const dateLabel = (date: string) => formatShortDate(`${date}T12:00:00-03:00`);
const sum = (rows: { amount: string }[]) => rows.reduce((s, r) => s + Number(r.amount), 0);

/** Marco común: título chico y gris, contenido que ocupa el resto de la card. */
function CardFrame({
  title,
  action,
  children,
  className,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <Card className="size-full min-h-0 gap-3">
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">{title}</CardTitle>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <div
        className={cn(
          '@container flex min-h-0 flex-1 flex-col gap-3 px-(--card-spacing)',
          className,
        )}
      >
        {children}
      </div>
    </Card>
  );
}

const Empty = ({ children }: { children: ReactNode }) => (
  <p className="grid flex-1 place-items-center text-center text-muted-foreground">{children}</p>
);

/** Zona de gráfico: ocupa el alto que sobra, sin altura propia. */
const ChartArea = ({ children }: { children: ReactNode }) => (
  <div className="min-h-0 flex-1">{children}</div>
);

const xAxisProps = {
  dataKey: 'date',
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
  minTickGap: 32,
  tickFormatter: dateLabel,
} as const;

const yAxisProps = {
  orientation: 'right',
  tickLine: false,
  axisLine: false,
  width: 44,
  tickCount: 4,
  tickFormatter: (v: number) => compact.format(v),
} as const;

function moneyTooltip(config: ChartConfig, currency: Currency) {
  return (
    <ChartTooltipContent
      labelFormatter={(_, p) => dateLabel(String(p?.[0]?.payload?.date ?? '').slice(0, 10))}
      formatter={(value, name) => (
        <span className="flex w-full justify-between gap-4">
          <span className="text-muted-foreground">{config[name as string]?.label}</span>
          <span className="font-medium tabular-nums">{formatMoney(String(value), currency)}</span>
        </span>
      )}
    />
  );
}

// --- Resumen

function KpiTile({
  label,
  value,
  delta,
  hint,
  selected,
  onSelect,
}: {
  label: string;
  value: ReactNode;
  delta: ReactNode;
  hint: string;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const body = (
    <div
      className={cn(
        'grid h-full gap-1 rounded-lg px-4 py-3 transition-colors @max-lg:px-2',
        selected && 'bg-primary/[.07] ring-1 ring-primary/25 ring-inset',
        onSelect && !selected && 'group-hover:bg-muted/60',
      )}
    >
      <span className={cn('text-sm', selected ? 'font-medium' : 'text-muted-foreground')}>
        {label}
      </span>
      <span className="text-[26px] leading-tight font-semibold tracking-[-.03em] tabular-nums @max-xl:text-xl @max-lg:text-sm">
        {value}
      </span>
      <span>{delta}</span>
    </div>
  );
  const cell = 'group border-r p-2 text-left last:border-r-0';
  return onSelect ? (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onSelect}
      title={hint}
      className={cn(
        cell,
        'focus-visible:outline-none [&:focus-visible>div]:ring-2 [&:focus-visible>div]:ring-ring',
      )}
    >
      {body}
    </button>
  ) : (
    <div title={hint} className={cell}>
      {body}
    </div>
  );
}

const Loading = () => <Skeleton className="size-full min-h-24" />;

function Summary({ data, currency, vs }: CardContext) {
  const [metric, setMetric] = useState<TransactionType>('expense');
  if (!data) return <Loading />;
  const t = data.totals;
  const income = Number(t.income);
  const expense = Number(t.expense);
  const fmt = (n: number) => formatMoney(String(n), currency);
  const series = data.days.reduce<{ date: string; actual: number; anterior: number }[]>(
    (rows, d, i) => {
      const last = rows.at(-1);
      rows.push({
        date: d.date,
        actual: (last?.actual ?? 0) + Number(d[metric]),
        anterior: (last?.anterior ?? 0) + Number(data.prevDays[i]?.[metric] ?? 0),
      });
      return rows;
    },
    [],
  );
  const config = {
    actual: {
      label: 'Este período',
      color: metric === 'expense' ? 'var(--chart-5)' : 'var(--chart-1)',
    },
    anterior: { label: 'Período anterior', color: 'var(--chart-2)' },
  } satisfies ChartConfig;

  return (
    <Card className="@container size-full min-h-0 gap-0 py-0">
      <div className="grid grid-cols-3 border-b">
        <KpiTile
          label="Gastos"
          selected={metric === 'expense'}
          onSelect={() => setMetric('expense')}
          value={<Money amount={expense} currency={currency} />}
          delta={
            <Delta current={expense} previous={Number(t.prevExpense)} vs={vs} invert format={fmt} />
          }
          hint="Gastos confirmados del período, contra el mismo tramo del período anterior."
        />
        <KpiTile
          label="Ingresos"
          selected={metric === 'income'}
          onSelect={() => setMetric('income')}
          value={<Money amount={income} currency={currency} />}
          delta={<Delta current={income} previous={Number(t.prevIncome)} vs={vs} format={fmt} />}
          hint="Ingresos confirmados del período, contra el mismo tramo del período anterior."
        />
        <KpiTile
          label="Neto"
          value={<Money amount={income - expense} currency={currency} signed />}
          delta={
            <Delta
              current={income - expense}
              previous={Number(t.prevIncome) - Number(t.prevExpense)}
              vs={vs}
              format={fmt}
            />
          }
          hint="Ingresos menos gastos del período."
        />
      </div>
      <div className="min-h-0 flex-1 p-4 pt-3">
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <AreaChart data={series} margin={{ left: 4, right: 4, top: 8 }}>
            <defs>
              <linearGradient id="fill-actual" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-actual)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--color-actual)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis {...xAxisProps} />
            <YAxis {...yAxisProps} />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={moneyTooltip(config, currency)}
            />
            <Line
              dataKey="anterior"
              type="monotone"
              stroke="var(--color-anterior)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
              isAnimationActive={false}
            />
            <Area
              dataKey="actual"
              type="monotone"
              stroke="var(--color-actual)"
              strokeWidth={2}
              fill="url(#fill-actual)"
              dot={false}
            />
          </AreaChart>
        </ChartContainer>
      </div>
    </Card>
  );
}

// --- Ingresos Pro / Gastos Pro

function TypePro({ type, ctx }: { type: TransactionType; ctx: CardContext }) {
  const { data, currency, vs } = ctx;
  const { data: categories = [] } = useQuery(categoriesQuery);
  const key = DASHBOARD_CARDS[type === 'income' ? 'income_pro' : 'expense_pro'].title;
  if (!data)
    return (
      <CardFrame title={key}>
        <Loading />
      </CardFrame>
    );
  const total = Number(type === 'income' ? data.totals.income : data.totals.expense);
  const prev = Number(type === 'income' ? data.totals.prevIncome : data.totals.prevExpense);
  const rows = data.categories.filter((c) => c.type === type);
  const top = rows.slice(0, 3);
  const days = Math.max(1, data.days.length);
  const color = type === 'income' ? 'var(--chart-1)' : 'var(--chart-5)';
  const config = {
    amount: { label: type === 'income' ? 'Ingresos' : 'Gastos', color },
  } satisfies ChartConfig;
  const bars = data.days.map((d) => ({ date: d.date, amount: Number(d[type]) }));
  const fmt = (n: number) => formatMoney(String(n), currency);

  return (
    <CardFrame title={key}>
      <div className="flex items-end justify-between gap-4">
        <div className="grid gap-1">
          <span className="text-[26px] leading-tight font-semibold tracking-[-.03em]">
            <Money amount={total} currency={currency} />
          </span>
          <Delta current={total} previous={prev} vs={vs} invert={type === 'expense'} format={fmt} />
        </div>
        <div
          className="grid justify-items-end gap-0.5"
          title="Total del período dividido por los días transcurridos."
        >
          <span className="text-xs text-muted-foreground">Por día</span>
          <span className="font-medium tabular-nums">{fmt(total / days)}</span>
        </div>
      </div>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <BarChart data={bars} margin={{ left: 4, right: 4, top: 4 }}>
            <XAxis {...xAxisProps} />
            <ChartTooltip cursor={false} content={moneyTooltip(config, currency)} />
            <Bar
              dataKey="amount"
              fill="var(--color-amount)"
              radius={[3, 3, 0, 0]}
              maxBarSize={14}
            />
          </BarChart>
        </ChartContainer>
      </ChartArea>
      {top.length > 0 && (
        <div className="grid gap-2">
          <div className="flex h-1.5 gap-0.5 overflow-hidden rounded-full">
            {top.map((c, i) => (
              <span
                key={c.categoryId ?? 'none'}
                className="bg-current"
                style={{
                  width: `${(100 * Number(c.amount)) / (total || 1)}%`,
                  color,
                  opacity: 1 - i * 0.3,
                }}
              />
            ))}
            <span className="flex-1 bg-border" />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {top.map((c) => {
              const cat = categories.find((x) => x.id === c.categoryId);
              return (
                <span key={c.categoryId ?? 'none'} className="truncate">
                  {cat?.emoji ?? '🏷️'} {cat?.name ?? 'Sin categoría'}{' '}
                  <span className="tabular-nums">
                    {Math.round((100 * Number(c.amount)) / (total || 1))}%
                  </span>
                </span>
              );
            })}
          </div>
        </div>
      )}
    </CardFrame>
  );
}

// --- Flujo de efectivo

/** Un punto por día hasta ~un mes; por semana hasta ~cuatro; por mes en adelante. */
function bucket(days: DashboardData['days']) {
  const size = days.length <= 31 ? 1 : days.length <= 120 ? 7 : 30;
  const out: { date: string; income: number; expense: number }[] = [];
  for (let i = 0; i < days.length; i += size) {
    const slice = days.slice(i, i + size);
    out.push({
      date: slice[0]!.date,
      income: slice.reduce((s, d) => s + Number(d.income), 0),
      expense: -slice.reduce((s, d) => s + Number(d.expense), 0),
    });
  }
  return out;
}

function CashFlow({ data, currency }: CardContext) {
  const title = DASHBOARD_CARDS.cash_flow.title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading />
      </CardFrame>
    );
  const points = bucket(data.days);
  const net = Number(data.totals.income) - Number(data.totals.expense);
  const config = {
    income: { label: 'Ingresos', color: 'var(--chart-1)' },
    expense: { label: 'Gastos', color: 'var(--chart-5)' },
  } satisfies ChartConfig;
  return (
    <CardFrame
      title={title}
      action={<Money amount={net} currency={currency} signed className="text-sm font-medium" />}
    >
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <BarChart data={points} stackOffset="sign" margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...xAxisProps} />
            <YAxis
              {...yAxisProps}
              tickFormatter={(v: number) => (v < 0 ? '−' : '') + compact.format(Math.abs(v))}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  labelFormatter={(_, p) => dateLabel(String(p?.[0]?.payload?.date ?? ''))}
                  formatter={(value, name) => (
                    <span className="flex w-full justify-between gap-4">
                      <span className="text-muted-foreground">
                        {config[name as 'income']?.label}
                      </span>
                      <span className="font-medium tabular-nums">
                        {formatMoney(String(Math.abs(Number(value))), currency)}
                      </span>
                    </span>
                  )}
                />
              }
            />
            <Bar
              dataKey="income"
              stackId="f"
              fill="var(--color-income)"
              maxBarSize={16}
              radius={[3, 3, 0, 0]}
            />
            <Bar
              dataKey="expense"
              stackId="f"
              fill="var(--color-expense)"
              maxBarSize={16}
              radius={[0, 0, 3, 3]}
            />
          </BarChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

// --- Balance histórico

function BalanceHistory({ data, currency }: CardContext) {
  const title = DASHBOARD_CARDS.balance_history.title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading />
      </CardFrame>
    );
  const points = data.balances.map((b) => ({ date: b.date, balance: Number(b.balance) }));
  if (points.length === 0)
    return (
      <CardFrame title={title}>
        <Empty>—</Empty>
      </CardFrame>
    );
  const first = points[0]!.balance;
  const last = points.at(-1)!.balance;
  const config = { balance: { label: 'Saldo', color: 'var(--chart-1)' } } satisfies ChartConfig;
  return (
    <CardFrame title={title}>
      <div className="grid gap-1">
        <span className="text-[26px] leading-tight font-semibold tracking-[-.03em]">
          <Money amount={last} currency={currency} />
        </span>
        <Delta
          current={last}
          previous={first}
          vs="vs inicio"
          format={(n) => formatMoney(String(n), currency)}
        />
      </div>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <AreaChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <defs>
              <linearGradient id="fill-balance" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-balance)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--color-balance)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <XAxis {...xAxisProps} />
            <YAxis hide />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={moneyTooltip(config, currency)}
            />
            <Area
              dataKey="balance"
              type="monotone"
              stroke="var(--color-balance)"
              strokeWidth={2}
              fill="url(#fill-balance)"
              dot={false}
            />
          </AreaChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

// --- Listas

function TransactionRows({
  from,
  to,
  status,
}: {
  from?: string;
  to?: string;
  status?: 'pending_review';
}) {
  const openDialog = useOpenDialog();
  const { data: categories = [] } = useQuery(categoriesQuery);
  // Los consumos con tarjeta no aparecen acá hasta que se paga el resumen, salvo los pendientes de revisar.
  const { data, isPending } = useQuery(
    transactionsQuery({ from, to, status, card: status ? undefined : 'none', limit: 12 }),
  );
  const rows = data?.items;
  if (isPending) return <Loading />;
  if (!rows?.length)
    return status ? (
      <Empty>
        <span className="grid justify-items-center gap-2">
          <CheckCheck className="size-5 text-primary" />
          Todo al día
        </span>
      </Empty>
    ) : (
      <Empty>Sin movimientos</Empty>
    );
  return (
    <div className="-mx-2 grid min-h-0 flex-1 content-start gap-0.5 overflow-y-auto overflow-x-hidden">
      {rows.map((t) => {
        const cat = categories.find((c) => c.id === t.categoryId);
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => openDialog({ kind: 'transaction', transaction: t })}
            className="flex h-10 shrink-0 items-center gap-3 rounded-lg px-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
          >
            <span aria-hidden className="text-base">
              {cat?.emoji ?? (t.type === 'income' ? '💰' : '🧾')}
            </span>
            <span className="min-w-0 flex-1 truncate">{t.description}</span>
            <span className="text-xs text-muted-foreground @max-sm:hidden">
              {formatShortDate(t.occurredAt)}
            </span>
            <span
              className={cn(
                'shrink-0 text-right tabular-nums',
                t.type === 'income' && 'text-positive',
              )}
            >
              {t.type === 'income' ? '+' : '−'}
              {formatMoney(t.amount, t.currency)}
            </span>
          </button>
        );
      })}
    </div>
  );
}

const seeAll = (
  <Button variant="ghost" size="sm" asChild>
    <Link to="/movimientos">
      Ver todos <ArrowRight />
    </Link>
  </Button>
);

function PendingReview() {
  const { data } = useQuery(transactionsQuery({ status: 'pending_review', limit: 1 }));
  return (
    <CardFrame
      title={DASHBOARD_CARDS.pending_review.title}
      action={
        data?.total ? (
          <span className="inline-flex items-center gap-1.5 text-sm font-medium text-warning tabular-nums">
            <span className="size-1.5 rounded-full bg-warning" /> {data.total}
          </span>
        ) : undefined
      }
    >
      <TransactionRows status="pending_review" />
    </CardFrame>
  );
}

// --- Categorías

function ByCategory({ data, currency }: CardContext) {
  const [type, setType] = useState<TransactionType>('expense');
  const { data: categories = [] } = useQuery(categoriesQuery);
  const title = DASHBOARD_CARDS.by_category.title;
  const toggle = (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={type}
      onValueChange={(v) => v && setType(v as TransactionType)}
      aria-label="Tipo"
    >
      <ToggleGroupItem value="expense">Gastos</ToggleGroupItem>
      <ToggleGroupItem value="income">Ingresos</ToggleGroupItem>
    </ToggleGroup>
  );
  if (!data)
    return (
      <CardFrame title={title} action={toggle}>
        <Loading />
      </CardFrame>
    );
  const rows = data.categories.filter((c) => c.type === type);
  const total = sum(rows);
  const max = Number(rows[0]?.amount ?? 0);
  return (
    <CardFrame title={title} action={toggle}>
      {rows.length === 0 ? (
        <Empty>Sin {type === 'expense' ? 'gastos' : 'ingresos'}</Empty>
      ) : (
        <div className="grid min-h-0 flex-1 content-start gap-0.5 overflow-x-hidden overflow-y-auto">
          {rows.map((row) => {
            const cat = categories.find((c) => c.id === row.categoryId);
            return (
              <div
                key={row.categoryId ?? 'none'}
                className="relative flex h-10 shrink-0 items-center gap-3 px-1 pb-1.5"
              >
                <span aria-hidden className="text-base">
                  {cat?.emoji ?? '🏷️'}
                </span>
                <span className="flex-1 truncate">{cat?.name ?? 'Sin categoría'}</span>
                <span className="tabular-nums">{formatMoney(row.amount, currency)}</span>
                <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                  {Math.round((100 * Number(row.amount)) / total)}%
                </span>
                <span
                  aria-hidden
                  className="absolute inset-x-1 bottom-1 h-[3px] overflow-hidden rounded-full bg-border"
                >
                  <span
                    className={cn(
                      'absolute inset-y-0 left-0 rounded-full',
                      type === 'income' ? 'bg-primary/75' : 'bg-negative/75',
                    )}
                    style={{ width: `${Math.max(1.5, (100 * Number(row.amount)) / max)}%` }}
                  />
                </span>
              </div>
            );
          })}
        </div>
      )}
    </CardFrame>
  );
}

// --- Actividad (heatmap)

const LEVELS = ['bg-negative/20', 'bg-negative/40', 'bg-negative/65', 'bg-negative/90'];

function Heatmap({ data, currency }: CardContext) {
  const title = DASHBOARD_CARDS.activity_heatmap.title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading />
      </CardFrame>
    );
  const days = data.days;
  // Semanas de lunes a domingo; la primera se completa con huecos.
  const lead = (new Date(`${days[0]?.date ?? data.from}T12:00:00Z`).getUTCDay() + 6) % 7;
  const cells: (DashboardData['days'][number] | null)[] = [
    ...Array<null>(lead).fill(null),
    ...days,
  ];
  const weeks = Math.ceil(cells.length / 7);
  const max = Math.max(0, ...days.map((d) => Number(d.expense)));
  return (
    <CardFrame title={title}>
      {days.length === 0 ? (
        <Empty>—</Empty>
      ) : (
        <div
          className="grid min-h-0 flex-1 grid-flow-col content-center justify-center gap-[3px]"
          style={{
            gridTemplateRows: 'repeat(7, minmax(0, 26px))',
            gridTemplateColumns: `repeat(${weeks}, minmax(0, 26px))`,
          }}
        >
          {cells.map((d, i) =>
            d ? (
              <span
                key={d.date}
                title={`${dateLabel(d.date)} · ${formatMoney(d.expense, currency)}`}
                className={cn(
                  'min-h-0 min-w-0 rounded-[3px]',
                  Number(d.expense) > 0
                    ? LEVELS[Math.min(3, Math.ceil((4 * Number(d.expense)) / max) - 1)]
                    : 'bg-muted',
                )}
              />
            ) : (
              <span key={`pad-${i}`} />
            ),
          )}
        </div>
      )}
    </CardFrame>
  );
}

// --- Tarjetas vs. límite

function CardsVsLimit({ data, currency }: CardContext) {
  const { data: cards = [] } = useQuery(cardsQuery);
  const title = DASHBOARD_CARDS.cards_vs_limit.title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading />
      </CardFrame>
    );
  return (
    <CardFrame title={title}>
      {data.cards.length === 0 ? (
        <Empty>Sin tarjetas</Empty>
      ) : (
        <div className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto">
          {data.cards.map((c) => {
            const card = cards.find((x) => x.id === c.creditCardId);
            const spent = Number(c.spent);
            const limit = c.limit && Number(c.limit) > 0 ? Number(c.limit) : null;
            const pct = limit ? (100 * spent) / limit : null;
            return (
              <div key={c.creditCardId} className="grid gap-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="truncate">
                    {card?.name ?? 'Tarjeta'}
                    {card?.lastFour && (
                      <span className="text-muted-foreground"> ·· {card.lastFour}</span>
                    )}
                  </span>
                  <span className="tabular-nums">
                    {formatMoney(c.spent, currency)}
                    {limit && (
                      <span className="text-muted-foreground">
                        {' '}
                        / {formatMoney(c.limit!, currency)}
                      </span>
                    )}
                  </span>
                </div>
                {pct !== null ? (
                  <div className="flex items-center gap-2" title={`${Math.round(pct)}% del límite`}>
                    <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border">
                      <span
                        className={cn(
                          'block h-full rounded-full',
                          pct >= 90 ? 'bg-negative' : 'bg-primary/75',
                        )}
                        style={{ width: `${Math.min(100, pct)}%` }}
                      />
                    </span>
                    <span className="w-9 text-right text-xs text-muted-foreground tabular-nums">
                      {Math.round(pct)}%
                    </span>
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">sin límite</span>
                )}
              </div>
            );
          })}
        </div>
      )}
    </CardFrame>
  );
}

export function DashboardCard({ cardKey, ctx }: { cardKey: DashboardCardKey; ctx: CardContext }) {
  switch (cardKey) {
    case 'summary':
      return <Summary {...ctx} />;
    case 'income_pro':
      return <TypePro type="income" ctx={ctx} />;
    case 'expense_pro':
      return <TypePro type="expense" ctx={ctx} />;
    case 'cash_flow':
      return <CashFlow {...ctx} />;
    case 'balance_history':
      return <BalanceHistory {...ctx} />;
    case 'recent_transactions':
      return (
        <CardFrame title={DASHBOARD_CARDS.recent_transactions.title} action={seeAll}>
          <TransactionRows
            from={`${ctx.from}T00:00:00-03:00`}
            to={`${ctx.to}T23:59:59.999-03:00`}
          />
        </CardFrame>
      );
    case 'pending_review':
      return <PendingReview />;
    case 'by_category':
      return <ByCategory {...ctx} />;
    case 'activity_heatmap':
      return <Heatmap {...ctx} />;
    case 'cards_vs_limit':
      return <CardsVsLimit {...ctx} />;
  }
}
