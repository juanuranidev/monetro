import { CategoryCombobox, CategoryValue } from '@/components/category-combobox';
import { CategoryIcon } from '@/components/category-icon';
import { TruncatedText } from '@/components/truncated-text';
/*
 * Cards del dashboard. Cada una responde una pregunta; los números salen de GET /reporting/dashboard,
 * ya convertidos a la moneda del filtro. Comparación: mismo tramo del período anterior.
 */
import {
  type Category,
  type Currency,
  DASHBOARD_CARDS,
  type DashboardCardKey,
  type DashboardData,
  type TransactionType,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CheckCheck, Inbox } from '@/components/icons';
import { type ReactNode, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  Cell,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  Pie,
  PieChart,
  XAxis,
  YAxis,
} from 'recharts';
import { Delta } from '@/components/delta';
import { Money } from '@/components/money';
import { EmptyState } from '@/components/page-header';
import { StatBlock } from '@/components/stat-block';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cardSpendingRange } from './range';
import { Loading } from './loading';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatMonth, formatMoney, formatShortDate, shiftMonth } from '@/lib/format';
import { GrowBar, useChartEntrance } from '@/lib/chart-motion';
import {
  cardSpendingQuery,
  cardsQuery,
  categoriesQuery,
  transactionsQuery,
  categoryInflationQuery,
  realSalaryQuery,
  yearlyDataQuery,
  settingsQuery,
} from '@/lib/queries';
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
        <CardTitle className="text-xs font-medium text-muted-foreground">{title}</CardTitle>
        {/* El monto de la acción mide 28 px y el título 18,6: el margen negativo evita que el encabezado crezca cuando llega el dato. */}
        {action && <CardAction className="-my-1.5">{action}</CardAction>}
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

/** Estado vacío de una card: el de la app, compacto (`EmptyState` size sm). "—" queda como texto. */
const Empty = ({ children, icon }: { children: ReactNode; icon?: ReactNode }) =>
  children === '—' ? (
    <p className="grid flex-1 place-items-center text-center text-muted-foreground">—</p>
  ) : (
    <div data-autofit-empty className="grid place-items-center">
      <EmptyState size="sm" icon={icon ?? <Inbox />} title={children} />
    </div>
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
  amount,
  currency,
  signed,
  delta,
  hint,
  selected,
  onSelect,
}: {
  label: string;
  amount: number;
  currency: Currency;
  signed?: boolean;
  delta: ReactNode;
  hint: string;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const body = (
    <div
      className={cn(
        'h-full rounded-lg px-4 py-3 transition-colors @max-lg:px-2',
        'relative',
        selected &&
          'bg-raised ring-1 ring-border ring-inset after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-foreground/70',
        onSelect && !selected && 'group-hover:bg-muted/60 group-hover:text-foreground',
      )}
    >
      <StatBlock
        label={label}
        amount={amount}
        currency={currency}
        signed={signed}
        footer={delta}
        valueClassName="@max-xl:text-xl @max-lg:text-sm"
      />
    </div>
  );
  const cell = 'group cursor-pointer border-r p-2 text-left last:border-r-0';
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

type SummaryMetric = TransactionType | 'net';
const METRIC_TITLE: Record<SummaryMetric, string> = {
  income: 'Ingresos',
  expense: 'Gastos',
  net: 'Neto',
};

function Summary({ data, currency, vs }: CardContext) {
  const [metric, setMetric] = useState<SummaryMetric>('income');
  const chartMotion = useChartEntrance(!!data);
  if (!data) return <Loading />;
  const t = data.totals;
  const income = Number(t.income);
  const expense = Number(t.expense);
  const fmt = (n: number) => formatMoney(String(n), currency);
  const value = (d?: { income: string; expense: string }) =>
    d ? (metric === 'net' ? Number(d.income) - Number(d.expense) : Number(d[metric])) : 0;
  const series = data.days.reduce<
    { day: number; date: string; prevDate: string; actual: number; anterior: number }[]
  >((rows, d, i) => {
    const last = rows.at(-1);
    rows.push({
      day: i + 1,
      date: d.date,
      prevDate: data.prevDays[i]?.date ?? '',
      actual: (last?.actual ?? 0) + value(d),
      anterior: (last?.anterior ?? 0) + value(data.prevDays[i]),
    });
    return rows;
  }, []);
  const config = {
    actual: {
      label: 'Este período',
      color: metric === 'expense' ? 'var(--chart-5)' : 'var(--chart-1)',
    },
    anterior: { label: 'Período anterior', color: 'var(--chart-2)' },
  } satisfies ChartConfig;
  // El período anterior puede caer en otro año: ahí la fecha lleva el año, para no confundirlo.
  const yearOf = series[0]?.date.slice(0, 4);
  const dayText = (d: string) =>
    d.slice(0, 4) === yearOf ? dateLabel(d) : `${dateLabel(d)}/${d.slice(2, 4)}`;
  const span = (first?: string, last?: string) =>
    first && last ? `${dayText(first)} – ${dayText(last)}` : '';
  const actualSpan = span(series[0]?.date, series.at(-1)?.date);
  const prevSpan = span(series[0]?.prevDate, series.at(-1)?.prevDate);
  // Cada fila del tooltip lleva el trazo de su línea (continuo o punteado) y la fecha que representa.
  const tooltip = (
    <ChartTooltipContent
      hideIndicator
      labelFormatter={(_, p) => `Día ${p?.[0]?.payload?.day ?? ''} del período`}
      formatter={(v, name, item) => {
        const key = name as 'actual' | 'anterior';
        const date = key === 'actual' ? item.payload.date : item.payload.prevDate;
        return (
          <span className="flex w-full items-center gap-2">
            <span
              aria-hidden
              className="w-4 shrink-0 border-t-2"
              style={{
                borderColor: config[key].color,
                borderStyle: key === 'anterior' ? 'dashed' : 'solid',
              }}
            />
            <span className="text-muted-foreground">
              {config[key].label} · {date && dayText(date)}
            </span>
            <span className="ml-auto font-medium tabular-nums">
              {formatMoney(String(v), currency)}
            </span>
          </span>
        );
      }}
    />
  );

  return (
    <Card className="@container size-full min-h-0 gap-0 py-0">
      <div className="grid grid-cols-3 border-b">
        <KpiTile
          label="Ingresos"
          selected={metric === 'income'}
          onSelect={() => setMetric('income')}
          amount={income}
          currency={currency}
          delta={<Delta current={income} previous={Number(t.prevIncome)} vs={vs} format={fmt} />}
          hint="Ingresos confirmados del período, contra el mismo tramo del período anterior. Tocá para ver su evolución."
        />
        <KpiTile
          label="Gastos"
          selected={metric === 'expense'}
          onSelect={() => setMetric('expense')}
          amount={expense}
          currency={currency}
          delta={
            <Delta current={expense} previous={Number(t.prevExpense)} vs={vs} invert format={fmt} />
          }
          hint="Gastos confirmados del período, contra el mismo tramo del período anterior. Tocá para ver su evolución."
        />
        <KpiTile
          label="Neto"
          selected={metric === 'net'}
          onSelect={() => setMetric('net')}
          amount={income - expense}
          currency={currency}
          signed
          delta={
            <Delta
              current={income - expense}
              previous={Number(t.prevIncome) - Number(t.prevExpense)}
              vs={vs}
              format={fmt}
            />
          }
          hint="Ingresos menos gastos del período. Tocá para ver su evolución."
        />
      </div>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pt-3 text-xs text-muted-foreground">
        <span className="font-medium text-foreground">{METRIC_TITLE[metric]} acumulados</span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="w-4 border-t-2"
            style={{ borderColor: config.actual.color }}
          />
          Este período{actualSpan && ` (${actualSpan})`}
        </span>
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="w-4 border-t-2 border-dashed"
            style={{ borderColor: config.anterior.color }}
          />
          Período anterior{prevSpan && ` (${prevSpan})`}
        </span>
      </div>
      <div className="min-h-0 flex-1 p-4 pt-2">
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
              content={tooltip}
              itemSorter={(item) => (item.dataKey === 'actual' ? 0 : 1)}
            />
            <Line
              dataKey="anterior"
              type="monotone"
              stroke="var(--color-anterior)"
              strokeWidth={1.5}
              strokeDasharray="4 4"
              dot={false}
              {...chartMotion}
            />
            <Area
              {...chartMotion}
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
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={key}>
        <Loading variant="bars" />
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
          <span className="text-figure">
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
              {...chartMotion}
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
                  {cat && (
                    <CategoryIcon category={cat} className="mr-1 inline size-3.5 align-[-2px]" />
                  )}
                  {cat?.name ?? 'Sin categoría'}{' '}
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

/** Hasta este largo se dibuja un punto por día; más allá, uno por mes calendario. */
const DAILY_MAX_DAYS = 92;

/**
 * Todo el período pedido, sin saltear nada: un punto por día (o por mes en períodos largos).
 * Los días y meses sin movimientos van en cero, también los que todavía no llegaron.
 */
function bucket(data: DashboardData) {
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const dates: string[] = [];
  for (
    let t = Date.parse(`${data.from}T00:00:00Z`);
    t <= Date.parse(`${data.to}T00:00:00Z`);
    t += 86_400_000
  )
    dates.push(new Date(t).toISOString().slice(0, 10));
  const daily = dates.length <= DAILY_MAX_DAYS;
  const groups = new Map<string, { income: number; expense: number }>();
  for (const date of dates) {
    const key = daily ? date : date.slice(0, 7);
    const g = groups.get(key) ?? { income: 0, expense: 0 };
    g.income += Number(byDate.get(date)?.income ?? 0);
    g.expense += Number(byDate.get(date)?.expense ?? 0);
    groups.set(key, g);
  }
  const years = new Set(dates.map((d) => d.slice(0, 4)));
  return [...groups].map(([key, g]) => ({
    key,
    label: daily ? dateLabel(key) : monthLabel(key) + (years.size > 1 ? ` ${key.slice(2, 4)}` : ''),
    title: daily ? dateLabel(key) : `${monthLabel(key)} ${key.slice(0, 4)}`,
    income: g.income,
    expense: -g.expense,
  }));
}

function CashFlow({ data, currency }: CardContext) {
  const title = DASHBOARD_CARDS.cash_flow.title;
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading variant="bars" />
      </CardFrame>
    );
  const points = bucket(data);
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
            <XAxis
              {...xAxisProps}
              dataKey="label"
              tickFormatter={undefined}
              interval={points.length <= 12 ? 0 : 'preserveEnd'}
            />
            <YAxis
              {...yAxisProps}
              tickFormatter={(v: number) => (v < 0 ? '−' : '') + compact.format(Math.abs(v))}
            />
            <ChartTooltip
              cursor={false}
              content={
                <ChartTooltipContent
                  labelFormatter={(_, p) => String(p?.[0]?.payload?.title ?? '')}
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
              {...chartMotion}
              dataKey="income"
              stackId="f"
              fill="var(--color-income)"
              maxBarSize={16}
              radius={[3, 3, 0, 0]}
            />
            <Bar
              {...chartMotion}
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
  const chartMotion = useChartEntrance(!!data);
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
  const last = points.at(-1)!.balance;
  const config = { balance: { label: 'Saldo', color: 'var(--chart-1)' } } satisfies ChartConfig;
  return (
    <CardFrame title={title}>
      <div className="grid gap-1">
        <span className="text-figure">
          <Money amount={last} currency={currency} />
        </span>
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
              {...chartMotion}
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
  if (isPending) return <Loading variant="list" />;
  if (!rows?.length)
    return status ? (
      <Empty icon={<CheckCheck />}>Todo al día</Empty>
    ) : (
      <Empty>Sin movimientos</Empty>
    );
  return (
    <div
      data-autofit
      className="-mx-2 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-0.5 overflow-y-auto overflow-x-hidden"
    >
      {rows.map((t) => {
        const cat = categories.find((c) => c.id === t.categoryId);
        return (
          <button
            key={t.id}
            type="button"
            onClick={() => openDialog({ kind: 'transaction', transaction: t })}
            className="flex h-10 min-w-0 shrink-0 items-center gap-3 rounded-lg px-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
          >
            {cat ? (
              <CategoryIcon category={cat} className="size-4 text-muted-foreground" />
            ) : (
              <span aria-hidden className="shrink-0 text-base">
                {t.type === 'income' ? '💰' : '🧾'}
              </span>
            )}
            <TruncatedText className="min-w-0 flex-1">{t.description}</TruncatedText>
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
    <Link to="/transactions">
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

/** Un ranking (gastos o ingresos): cada categoría con su monto, su parte del total y una barra. */
function CategoryRanking({
  type,
  rows,
  categories,
  currency,
}: {
  type: TransactionType;
  rows: DashboardData['categories'];
  categories: Category[];
  currency: Currency;
}) {
  const label = type === 'expense' ? 'Gastos' : 'Ingresos';
  const total = sum(rows);
  const max = Number(rows[0]?.amount ?? 0);
  return (
    <section aria-label={label} className="grid min-h-0 min-w-0 flex-1 content-start gap-0.5">
      {rows.length > 0 && (
        <div className="mb-2 grid gap-0.5">
          <span className="text-figure tabular-nums">{formatMoney(String(total), currency)}</span>
          <span className="text-xs text-muted-foreground">
            {rows.length} {rows.length === 1 ? 'categoría' : 'categorías'}
          </span>
        </div>
      )}
      {rows.length === 0 ? (
        <Empty>Sin {label.toLowerCase()}</Empty>
      ) : (
        rows.map((row) => {
          const cat = categories.find((c) => c.id === row.categoryId);
          return (
            <div
              key={`${type}-${row.categoryId ?? 'none'}`}
              className="relative flex h-10 shrink-0 items-center gap-3 px-1 pb-1.5"
            >
              {cat && <CategoryIcon category={cat} className="size-4 text-muted-foreground" />}
              <span className="flex-1 truncate">{cat?.name ?? 'Sin categoría'}</span>
              <span className="tabular-nums">{formatMoney(row.amount, currency)}</span>
              <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                {total > 0 ? Math.round((100 * Number(row.amount)) / total) : 0}%
              </span>
              <span
                aria-hidden
                className="absolute inset-x-1 bottom-1 h-[3px] overflow-hidden rounded-full bg-border"
              >
                <GrowBar
                  className={cn(
                    'absolute inset-y-0 left-0 rounded-full',
                    type === 'income' ? 'bg-primary/75' : 'bg-negative/75',
                  )}
                  width={`${Math.max(1.5, (100 * Number(row.amount)) / max)}%`}
                />
              </span>
            </div>
          );
        })
      )}
    </section>
  );
}

/** Ranking de gastos o de ingresos por categoría, cada uno en su propia card. */
function ByCategory({ type, ctx }: { type: TransactionType; ctx: CardContext }) {
  const { data, currency } = ctx;
  const { data: categories = [] } = useQuery(categoriesQuery);
  const title =
    DASHBOARD_CARDS[type === 'expense' ? 'expense_by_category' : 'income_by_category'].title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading variant="list" />
      </CardFrame>
    );
  return (
    <CardFrame title={title}>
      <div data-autofit className="grid min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <CategoryRanking
          type={type}
          rows={data.categories.filter((c) => c.type === type)}
          categories={categories}
          currency={currency}
        />
      </div>
    </CardFrame>
  );
}

// --- Actividad (heatmap)

// Cuatro intensidades del gasto: se leen bien sobre la card oscura.
const LEVELS = ['bg-negative/35', 'bg-negative/55', 'bg-negative/75', 'bg-negative'];

function Heatmap({ data, currency }: CardContext) {
  const title = DASHBOARD_CARDS.activity_heatmap.title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading variant="grid" />
      </CardFrame>
    );
  // Todos los días del período elegido, también los que no tienen movimientos ni llegaron todavía.
  const byDate = new Map(data.days.map((d) => [d.date, d]));
  const span: string[] = [];
  const end = Date.parse(`${data.to}T12:00:00Z`);
  for (let t = Date.parse(`${data.from}T12:00:00Z`); t <= end; t += 864e5) {
    span.push(new Date(t).toISOString().slice(0, 10));
  }
  // Semanas de lunes a domingo; la primera se completa con huecos.
  const lead = (new Date(`${data.from}T12:00:00Z`).getUTCDay() + 6) % 7;
  const cells: (string | null)[] = [...Array<null>(lead).fill(null), ...span];
  const weeks = Math.ceil(cells.length / 7);
  const max = Math.max(0, ...data.days.map((d) => Number(d.expense)));
  return (
    <CardFrame title={title}>
      <div className="flex min-h-0 flex-1 items-center justify-center">
        <div
          className="grid min-h-0 grid-flow-col gap-[3px]"
          style={{
            gridTemplateRows: 'repeat(7, 22px)',
            gridTemplateColumns: `repeat(${weeks}, 22px)`,
          }}
        >
          {cells.map((date, i) => {
            if (!date) return <span key={`pad-${i}`} />;
            const day = byDate.get(date);
            const expense = Number(day?.expense ?? 0);
            const future = date > data.until;
            const label = future
              ? `${dateLabel(date)} · todavía no llegó`
              : `${dateLabel(date)} · ${expense > 0 ? formatMoney(String(expense), currency) : 'sin gastos'}`;
            return (
              <span
                key={date}
                title={label}
                className={cn(
                  'rounded-[4px]',
                  expense > 0
                    ? LEVELS[Math.min(3, Math.ceil((4 * expense) / max) - 1)]
                    : cn('bg-muted', future && 'opacity-40'),
                )}
              />
            );
          })}
        </div>
      </div>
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
        <Loading variant="list" />
      </CardFrame>
    );
  return (
    <CardFrame title={title}>
      {data.cards.length === 0 ? (
        <Empty>Sin tarjetas</Empty>
      ) : (
        <div data-autofit className="grid min-h-0 flex-1 content-start gap-3 overflow-y-auto">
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
                      <GrowBar
                        className={cn(
                          'block h-full rounded-full',
                          pct >= 90 ? 'bg-negative' : 'bg-primary/75',
                        )}
                        width={`${Math.min(100, pct)}%`}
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

// --- Solo ingresos / solo gastos

function OnlyType({
  type,
  ctx,
  chart = true,
}: {
  type: TransactionType;
  ctx: CardContext;
  chart?: boolean;
}) {
  const { data, currency, vs } = ctx;
  const titleKey = chart
    ? type === 'income'
      ? 'income_only'
      : 'expense_only'
    : type === 'income'
      ? 'income_total'
      : 'expense_total';
  const title = DASHBOARD_CARDS[titleKey].title;
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading />
      </CardFrame>
    );
  const total = Number(type === 'income' ? data.totals.income : data.totals.expense);
  const prev = Number(type === 'income' ? data.totals.prevIncome : data.totals.prevExpense);
  const config = {
    amount: {
      label: type === 'income' ? 'Ingresos' : 'Gastos',
      color: type === 'income' ? 'var(--chart-1)' : 'var(--chart-5)',
    },
  } satisfies ChartConfig;
  const points = data.days.map((d) => ({ date: d.date, amount: Number(d[type]) }));
  const fmt = (n: number) => formatMoney(String(n), currency);
  if (!chart) {
    // Solo número: una fila compacta, valor a la izquierda y variación a la derecha.
    return (
      <CardFrame title={title} className="justify-center gap-1 pb-1">
        <div className="flex items-end justify-between gap-3">
          <span className="text-xl leading-tight font-semibold tracking-[-.02em] tabular-nums">
            <Money amount={total} currency={currency} />
          </span>
          {prev !== 0 && (
            <Delta
              current={total}
              previous={prev}
              vs={vs}
              invert={type === 'expense'}
              format={fmt}
            />
          )}
        </div>
      </CardFrame>
    );
  }
  return (
    <CardFrame title={title}>
      <div className="grid gap-1">
        <span className="text-figure">
          <Money amount={total} currency={currency} />
        </span>
        {(chart || prev !== 0) && (
          <Delta current={total} previous={prev} vs={vs} invert={type === 'expense'} format={fmt} />
        )}
      </div>
      {chart && (
        <ChartArea>
          <ChartContainer config={config} className="aspect-auto h-full w-full">
            <AreaChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
              <defs>
                <linearGradient id={`fill-only-${type}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-amount)" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="var(--color-amount)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis {...xAxisProps} />
              <ChartTooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={moneyTooltip(config, currency)}
              />
              <Area
                {...chartMotion}
                dataKey="amount"
                type="monotone"
                stroke="var(--color-amount)"
                strokeWidth={2}
                fill={`url(#fill-only-${type})`}
                dot={false}
              />
            </AreaChart>
          </ChartContainer>
        </ChartArea>
      )}
    </CardFrame>
  );
}

// --- Dona por categoría

/** Las cinco categorías más grandes, cada una un poco más clara; el resto va en gris. */
const SLICE_OPACITY = [1, 0.8, 0.62, 0.46, 0.32];

function Donut({ type, ctx }: { type: TransactionType; ctx: CardContext }) {
  const { data, currency } = ctx;
  const { data: categories = [] } = useQuery(categoriesQuery);
  const title = DASHBOARD_CARDS[type === 'income' ? 'income_donut' : 'expense_donut'].title;
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading variant="donut" />
      </CardFrame>
    );
  const rows = data.categories.filter((c) => c.type === type);
  const total = sum(rows);
  const color = type === 'income' ? 'var(--positive)' : 'var(--negative)';
  const slices = rows.slice(0, 5).map((r, i) => {
    const cat = categories.find((c) => c.id === r.categoryId);
    return {
      name: cat?.name ?? 'Sin categoría',
      category: cat ?? null,
      amount: Number(r.amount),
      fill: color,
      opacity: SLICE_OPACITY[i]!,
    };
  });
  const rest = sum(rows.slice(5));
  if (rest > 0)
    slices.push({
      name: `Otras (${rows.length - 5})`,
      category: null,
      amount: rest,
      fill: 'var(--muted-foreground)',
      opacity: 0.35,
    });
  const config = {
    amount: { label: type === 'income' ? 'Ingresos' : 'Gastos', color },
  } satisfies ChartConfig;
  return (
    <CardFrame
      title={title}
      action={
        rows.length > 0 ? (
          <Money amount={total} currency={currency} className="text-sm font-medium" />
        ) : undefined
      }
    >
      {rows.length === 0 ? (
        <Empty>Sin {type === 'income' ? 'ingresos' : 'gastos'}</Empty>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col gap-3 @md:flex-row">
          <div className="min-h-32 flex-1 @md:basis-1/2">
            <ChartContainer config={config} className="aspect-auto h-full w-full">
              <PieChart>
                <ChartTooltip
                  cursor={false}
                  content={
                    <ChartTooltipContent
                      hideLabel
                      nameKey="name"
                      formatter={(value) =>
                        `${formatMoney(String(value), currency)} · ${Math.round((100 * Number(value)) / (total || 1))}%`
                      }
                    />
                  }
                />
                <Pie
                  data={slices}
                  dataKey="amount"
                  nameKey="name"
                  innerRadius="62%"
                  outerRadius="95%"
                  stroke="none"
                  isAnimationActive={false}
                >
                  {slices.map((s, i) => (
                    <Cell key={i} fill={s.fill} fillOpacity={s.opacity} />
                  ))}
                </Pie>
              </PieChart>
            </ChartContainer>
          </div>
          {/* Leyenda: el color de cada porción, su categoría, el monto y el porcentaje. */}
          <ul className="grid min-w-0 content-center gap-1.5 text-xs @md:basis-1/2 @md:self-center">
            {slices.map((s, i) => (
              <li key={i} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className="size-2.5 shrink-0 rounded-sm"
                  style={{ background: s.fill, opacity: s.opacity }}
                />
                {s.category && <CategoryIcon category={s.category} className="size-3.5 shrink-0" />}
                <span className="min-w-0 flex-1 truncate">{s.name}</span>
                <span className="tabular-nums text-muted-foreground">
                  {formatMoney(String(s.amount), currency)}
                </span>
                <span className="w-9 text-right font-medium tabular-nums">
                  {Math.round((100 * s.amount) / (total || 1))}%
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </CardFrame>
  );
}

// --- Anual: el año se elige en la card y arranca en el año del período del filtro

const MONTH_LABELS = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
];
const monthLabel = (month: string) => MONTH_LABELS[Number(month.slice(5, 7)) - 1] ?? month;
const monthAxis = { dataKey: 'label', tickLine: false, axisLine: false, tickMargin: 8 } as const;

/** Del año más nuevo (o el elegido) hasta el primero con movimientos. */
function yearOptions(first: number | undefined, year: number) {
  const now = new Date().getFullYear();
  const top = Math.max(now, year);
  const bottom = Math.min(first ?? year, year);
  return Array.from({ length: top - bottom + 1 }, (_, i) => top - i);
}

function YearPicker({
  value,
  options,
  onChange,
}: {
  value: number;
  options: number[];
  onChange: (year: number) => void;
}) {
  return (
    <Select value={String(value)} onValueChange={(v) => onChange(Number(v))}>
      <SelectTrigger size="sm" aria-label="Año" className="w-24">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((y) => (
          <SelectItem key={y} value={String(y)}>
            {y}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function useYear(ctx: CardContext, categoryId?: string) {
  const [year, setYear] = useState(() => Number(ctx.to.slice(0, 4)));
  const query = useQuery(
    yearlyDataQuery({ currency: ctx.currency, year, categoryId, convert: 'false' }),
  );
  return { year, setYear, query, data: query.data };
}

/** Tooltip de las cards por mes: la etiqueta ya es el mes. */
// Muestra, junto a cada nombre, el trazo de su línea (punteado si la serie es punteada).
function LineKey({ color, dashed }: { color?: string; dashed?: boolean }) {
  return (
    <span
      aria-hidden
      className="w-4 shrink-0 border-t-2"
      style={{ borderColor: color, borderTopStyle: dashed ? 'dashed' : 'solid' }}
    />
  );
}

function monthTooltip(config: ChartConfig, currency: Currency, dashed: string[] = []) {
  return (
    <ChartTooltipContent
      hideIndicator
      formatter={(value, name, item) => (
        <span className="flex w-full items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-muted-foreground">
            <LineKey color={item.color} dashed={dashed.includes(name as string)} />
            {config[name as string]?.label}
          </span>
          <span className="font-medium tabular-nums">
            {value == null ? '—' : formatMoney(String(value), currency)}
          </span>
        </span>
      )}
    />
  );
}

function NetByMonth({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const { year, setYear, data } = useYear(ctx);
  const title = DASHBOARD_CARDS.net_by_month.title;
  const picker = (
    <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
  );
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title} action={picker}>
        <Loading variant="bars" />
      </CardFrame>
    );
  if (data.months.length === 0)
    return (
      <CardFrame title={title} action={picker}>
        <Empty>Año sin datos</Empty>
      </CardFrame>
    );
  const points = data.months.map((m) => ({
    label: monthLabel(m.month),
    net: Number(m.income) - Number(m.expense),
  }));
  const total = points.reduce((s, p) => s + p.net, 0);
  const config = { net: { label: 'Neto', color: 'var(--chart-1)' } } satisfies ChartConfig;
  return (
    <CardFrame title={title} action={picker}>
      <span className="text-figure" title="Suma de los meses mostrados">
        <Money amount={total} currency={currency} signed />
      </span>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <BarChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip cursor={false} content={monthTooltip(config, currency)} />
            <Bar {...chartMotion} dataKey="net" radius={[3, 3, 3, 3]} maxBarSize={18}>
              {points.map((p) => (
                <Cell key={p.label} fill={p.net < 0 ? 'var(--negative)' : 'var(--positive)'} />
              ))}
            </Bar>
          </BarChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

function IncomeVsExpenseByMonth({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const { year, setYear, data } = useYear(ctx);
  const title = DASHBOARD_CARDS.income_vs_expense_by_month.title;
  const picker = (
    <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
  );
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title} action={picker}>
        <Loading variant="bars" />
      </CardFrame>
    );
  if (data.months.length === 0)
    return (
      <CardFrame title={title} action={picker}>
        <Empty>Año sin datos</Empty>
      </CardFrame>
    );
  const points = data.months.map((m) => ({
    label: monthLabel(m.month),
    income: Number(m.income),
    expense: Number(m.expense),
  }));
  const config = {
    income: { label: 'Ingresos', color: 'var(--positive)' },
    expense: { label: 'Gastos', color: 'var(--negative)' },
  } satisfies ChartConfig;
  return (
    <CardFrame title={title} action={picker}>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <BarChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip cursor={false} content={monthTooltip(config, currency)} />
            <Bar
              {...chartMotion}
              dataKey="income"
              fill="var(--color-income)"
              radius={[3, 3, 0, 0]}
              maxBarSize={12}
            />
            <Bar
              {...chartMotion}
              dataKey="expense"
              fill="var(--color-expense)"
              radius={[3, 3, 0, 0]}
              maxBarSize={12}
            />
          </BarChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

function MonthlyTable({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const { year, setYear, data } = useYear(ctx);
  const title = DASHBOARD_CARDS.monthly_table.title;
  const picker = (
    <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
  );
  if (!data)
    return (
      <CardFrame title={title} action={picker}>
        <Loading variant="list" />
      </CardFrame>
    );
  if (data.months.length === 0)
    return (
      <CardFrame title={title} action={picker}>
        <Empty>Año sin datos</Empty>
      </CardFrame>
    );
  const rows = data.months.map((m) => {
    const income = Number(m.income);
    const expense = Number(m.expense);
    return { month: m.month, income, expense, net: income - expense };
  });
  const totals = rows.reduce(
    (t, r) => ({ income: t.income + r.income, expense: t.expense + r.expense, net: t.net + r.net }),
    { income: 0, expense: 0, net: 0 },
  );
  const avg = {
    income: totals.income / rows.length,
    expense: totals.expense / rows.length,
    net: totals.net / rows.length,
  };
  // Un mes sin movimientos se ve como guion, no como $0.
  const amount = (n: number) => (n === 0 ? '—' : formatMoney(String(n), currency));
  return (
    <CardFrame title={title} action={picker}>
      <div className="min-h-0 flex-1 overflow-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="px-2">Mes</TableHead>
              <TableHead className="px-2 text-right">Ingresos</TableHead>
              <TableHead className="px-2 text-right">Gastos</TableHead>
              <TableHead className="px-2 text-right">Neto</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.month}>
                <TableCell className="px-2">{monthLabel(r.month)}</TableCell>
                <TableCell className="px-2 text-right tabular-nums">{amount(r.income)}</TableCell>
                <TableCell className="px-2 text-right tabular-nums">{amount(r.expense)}</TableCell>
                <TableCell className={cn('text-right tabular-nums', r.net < 0 && 'text-negative')}>
                  {r.net === 0 ? '—' : formatMoney(String(r.net), currency)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell className="px-2 font-medium">Total</TableCell>
              <TableCell className="px-2 text-right font-medium tabular-nums">
                {amount(totals.income)}
              </TableCell>
              <TableCell className="px-2 text-right font-medium tabular-nums">
                {amount(totals.expense)}
              </TableCell>
              <TableCell className="px-2 text-right font-medium tabular-nums">
                {amount(totals.net)}
              </TableCell>
            </TableRow>
            <TableRow>
              <TableCell className="px-2 text-muted-foreground">Promedio</TableCell>
              <TableCell className="px-2 text-right tabular-nums text-muted-foreground">
                {amount(avg.income)}
              </TableCell>
              <TableCell className="px-2 text-right tabular-nums text-muted-foreground">
                {amount(avg.expense)}
              </TableCell>
              <TableCell className="px-2 text-right tabular-nums text-muted-foreground">
                {amount(avg.net)}
              </TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      </div>
    </CardFrame>
  );
}

const monthName = (month: string) => formatMonth(month).split(' ')[0]!.toLowerCase();

/** Cuánto creció (o cayó) un valor desde el primer mes del año: porcentaje claro y el detalle en el tooltip. */
function GrowthSince({
  from,
  to,
  currency,
}: {
  from: { month: string; amount: number };
  to: { month: string; amount: number };
  currency: Currency;
}) {
  if (!from.amount || from.month === to.month) return null;
  const pct = Math.round(((to.amount - from.amount) / from.amount) * 100);
  const sign = pct > 0 ? '+' : pct < 0 ? '−' : '';
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap tabular-nums"
      title={`${monthName(from.month)}: ${formatMoney(String(from.amount), currency)} → ${monthName(to.month)}: ${formatMoney(String(to.amount), currency)}`}
    >
      <span className={cn('font-medium', pct >= 0 ? 'text-positive' : 'text-negative')}>
        {`${sign}${Math.abs(pct)}%`}
      </span>
      <span className="text-muted-foreground">
        {pct === 0 ? 'igual que' : 'respecto de'} {monthName(from.month)}
      </span>
    </span>
  );
}

function CapitalEvolution({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const { year, setYear, data } = useYear(ctx);
  const title = DASHBOARD_CARDS.capital_evolution.title;
  const picker = (
    <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
  );
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title} action={picker}>
        <Loading />
      </CardFrame>
    );
  if (data.months.length === 0)
    return (
      <CardFrame title={title} action={picker}>
        <Empty>Año sin datos</Empty>
      </CardFrame>
    );
  const points = data.months.map((m) => ({
    label: monthLabel(m.month),
    balance: Number(m.balance),
  }));
  const first = points[0]!;
  const last = points.at(-1)!;
  const config = { balance: { label: 'Capital', color: 'var(--chart-1)' } } satisfies ChartConfig;
  return (
    <CardFrame title={title} action={picker}>
      <div className="grid gap-1">
        <span className="text-figure">
          <Money amount={last.balance} currency={currency} />
        </span>
        <GrowthSince
          from={{ month: data.months[0]!.month, amount: first.balance }}
          to={{ month: data.months.at(-1)!.month, amount: last.balance }}
          currency={currency}
        />
      </div>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <AreaChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <defs>
              <linearGradient id="fill-capital" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--color-balance)" stopOpacity={0.18} />
                <stop offset="100%" stopColor="var(--color-balance)" stopOpacity={0} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={monthTooltip(config, currency)}
            />
            <Area
              {...chartMotion}
              dataKey="balance"
              type="monotone"
              stroke="var(--color-balance)"
              strokeWidth={2}
              fill="url(#fill-capital)"
              dot={false}
            />
          </AreaChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

/**
 * Capital mes a mes de todo el año: cuentas (disponible) más plazos fijos vigentes, apilados. Siempre
 * muestra los 12 meses; los que todavía no empezaron quedan vacíos. El número grande es el capital al
 * cierre del período elegido, y la variación es contra el mes anterior al período.
 */
function CapitalMonthly({ data, currency, from }: CardContext) {
  const title = DASHBOARD_CARDS.capital_monthly.title;
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title}>
        <Loading />
      </CardFrame>
    );
  if (data.capital.length === 0)
    return (
      <CardFrame title={title}>
        <Empty>—</Empty>
      </CardFrame>
    );
  const points = data.capital.map((c) => ({
    label: monthLabel(c.month),
    available: c.available === null ? null : Number(c.available),
    fixedDeposits: c.fixedDeposits === null ? null : Number(c.fixedDeposits),
  }));
  const current = data.capital.find((c) => c.month === data.until.slice(0, 7));
  const before = data.capital.find((c) => c.month === shiftMonth(from.slice(0, 7), -1));
  const config = {
    available: { label: 'Disponible', color: 'var(--chart-2)' },
    fixedDeposits: { label: 'Plazos fijos', color: 'var(--chart-1)' },
  } satisfies ChartConfig;
  return (
    <CardFrame title={title}>
      <div className="grid gap-1">
        <span className="text-figure">
          {current?.total ? <Money amount={current.total} currency={currency} /> : '—'}
        </span>
        {current?.total && before?.total && (
          <Delta
            current={Number(current.total)}
            previous={Number(before.total)}
            vs={`vs ${monthLabel(before.month)}`}
            format={(n) => formatMoney(String(n), currency)}
          />
        )}
        <div className="flex gap-3 text-xs text-muted-foreground">
          {Object.values(config).map((s) => (
            <span key={s.label} className="flex items-center gap-1.5">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.label}
            </span>
          ))}
        </div>
      </div>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <AreaChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={monthTooltip(config, currency)}
            />
            <Area
              {...chartMotion}
              dataKey="available"
              stackId="capital"
              type="monotone"
              stroke="var(--color-available)"
              fill="var(--color-available)"
              fillOpacity={0.12}
              strokeWidth={1.5}
              dot={false}
              connectNulls={false}
            />
            <Area
              {...chartMotion}
              dataKey="fixedDeposits"
              stackId="capital"
              type="monotone"
              stroke="var(--color-fixedDeposits)"
              fill="var(--color-fixedDeposits)"
              fillOpacity={0.22}
              strokeWidth={2}
              dot={false}
              connectNulls={false}
            />
          </AreaChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

function CategoryEvolution({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const title = DASHBOARD_CARDS.category_evolution.title;
  const { data: categories = [] } = useQuery(categoriesQuery);
  // Sin elegir, la API mide la primera categoría creada del usuario.
  const [pick, setPick] = useState<string | undefined>(undefined);
  const { year, setYear, data } = useYear(ctx, pick);
  const selected = pick ?? data?.categoryId ?? undefined;
  const cat = categories.find((c) => c.id === selected);
  const action = (
    <div className="flex flex-wrap gap-1.5">
      {categories.length > 0 && (
        <CategoryCombobox value={selected} onSelect={(id) => setPick(id ?? undefined)} align="end">
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            aria-label="Categoría"
            className="max-w-44 font-normal"
          >
            <CategoryValue id={selected} placeholder="Categoría" />
          </Button>
        </CategoryCombobox>
      )}
      <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
    </div>
  );
  const chartMotion = useChartEntrance(!!data);
  if (categories.length === 0)
    return (
      <CardFrame title={title}>
        <Empty>Creá una categoría para verla acá.</Empty>
      </CardFrame>
    );
  if (!data)
    return (
      <CardFrame title={title}>
        {action}
        <Loading variant="bars" />
      </CardFrame>
    );
  if (data.months.length === 0)
    return (
      <CardFrame title={title}>
        {action}
        <Empty>Año sin datos</Empty>
      </CardFrame>
    );
  const points = data.months.map((m) => ({
    label: monthLabel(m.month),
    income: Number(m.categoryIncome),
    expense: Number(m.categoryExpense),
  }));
  const total = points.reduce((s, p) => s + p.income + p.expense, 0);
  const config = {
    income: { label: 'Ingresos', color: 'var(--positive)' },
    expense: { label: 'Gastos', color: 'var(--negative)' },
  } satisfies ChartConfig;
  return (
    <CardFrame title={title}>
      {action}
      <div className="grid gap-1">
        <span className="text-xs text-muted-foreground">{cat?.name ?? 'Sin categoría'}</span>
        <span className="text-figure">
          <Money amount={total} currency={currency} />
        </span>
      </div>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <BarChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip cursor={false} content={monthTooltip(config, currency)} />
            <Bar
              {...chartMotion}
              dataKey="income"
              stackId="c"
              fill="var(--color-income)"
              maxBarSize={16}
              radius={[3, 3, 0, 0]}
            />
            <Bar
              {...chartMotion}
              dataKey="expense"
              stackId="c"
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

const INFLATION_CATEGORY_KEY = 'monetro:category-vs-inflation';

function CategoryVsInflation({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const title = DASHBOARD_CARDS.category_vs_inflation.title;
  const { data: categories = [] } = useQuery(categoriesQuery);
  // Se recuerda la última categoría elegida; sin ninguna, la API mide la primera que creó el usuario.
  const [saved, setSaved] = useState(
    () => localStorage.getItem(INFLATION_CATEGORY_KEY) ?? undefined,
  );
  // Una categoría borrada se ignora.
  const pick =
    saved && categories.length > 0 && !categories.some((c) => c.id === saved) ? undefined : saved;
  const choose = (id: string | undefined) => {
    setSaved(id);
    if (id) localStorage.setItem(INFLATION_CATEGORY_KEY, id);
    else localStorage.removeItem(INFLATION_CATEGORY_KEY);
  };
  const [year, setYear] = useState(() => Number(ctx.to.slice(0, 4)));
  const { data } = useQuery(categoryInflationQuery({ currency, year, categoryId: pick }));
  const selected = pick ?? data?.categoryId ?? undefined;
  const action = (
    <div className="flex flex-wrap gap-1.5">
      {categories.length > 0 && (
        <CategoryCombobox value={selected} onSelect={(id) => choose(id ?? undefined)} align="end">
          <Button
            variant="outline"
            size="sm"
            role="combobox"
            aria-label="Categoría"
            className="max-w-44 font-normal"
          >
            <CategoryValue id={selected} placeholder="Categoría" />
          </Button>
        </CategoryCombobox>
      )}
      <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
    </div>
  );
  const chartMotion = useChartEntrance(!!data);
  if (categories.length === 0)
    return (
      <CardFrame title={title}>
        <Empty>Creá una categoría para verla acá.</Empty>
      </CardFrame>
    );
  if (!data)
    return (
      <CardFrame title={title}>
        {action}
        <Loading variant="bars" />
      </CardFrame>
    );
  if (data.months.every((m) => m.paid === null))
    return (
      <CardFrame title={title}>
        {action}
        <Empty>Sin gastos en esta categoría este año</Empty>
      </CardFrame>
    );
  const points = data.months.map((m) => ({
    label: monthLabel(m.month),
    paid: m.paid === null ? null : Number(m.paid),
    withInflation: m.withInflation === null ? null : Number(m.withInflation),
  }));
  const config = {
    paid: { label: 'Lo que pagaste', color: 'var(--chart-3)' },
    withInflation: {
      label: 'Con la inflación',
      color: 'var(--chart-2)',
    },
  } satisfies ChartConfig;
  const { summary } = data;
  const pct = (v: string) => `${Number(v) > 0 ? '+' : ''}${v.replace('.', ',')} %`;
  const lastIpc = data.lastIpcMonth ? monthShort(data.lastIpcMonth) : null;
  // Lo que pagaste el último mes comparado contra lo que habría costado siguiendo la inflación.
  const end = summary ? data.months.find((m) => m.month === summary.to) : undefined;
  const paidEnd = end?.paid == null ? null : Number(end.paid);
  const inflationEnd = end?.withInflation == null ? null : Number(end.withInflation);
  const gap = paidEnd !== null && inflationEnd ? (paidEnd / inflationEnd - 1) * 100 : null;
  const gapRounded = gap === null ? 0 : Math.round(gap);
  // Pagar más de lo que sube la inflación es malo (rosa); pagar menos, bueno (esmeralda).
  const tone = gapRounded > 0 ? 'text-negative' : gapRounded < 0 ? 'text-positive' : '';
  return (
    <CardFrame title={title}>
      {action}
      <div className="grid gap-2">
        {summary && gap !== null ? (
          <>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <span className={cn('text-figure', tone)}>
                {gapRounded > 0 ? '+' : gapRounded < 0 ? '−' : ''}
                {Math.abs(gapRounded)} %
              </span>
              <span className="text-xs text-muted-foreground">
                {gapRounded === 0
                  ? 'igual que lo que subió la inflación'
                  : gapRounded > 0
                    ? 'más que lo que subió la inflación'
                    : 'menos que lo que subió la inflación'}
              </span>
            </div>
            <dl className="grid grid-cols-2 gap-3">
              <div className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">
                  Pagaste en {monthLabel(summary.to)}
                </dt>
                <dd className="text-sm font-medium">
                  <Money amount={paidEnd!} currency={currency} />
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className="text-xs text-muted-foreground">Con la inflación pagarías</dt>
                <dd className="text-sm font-medium">
                  <Money amount={inflationEnd!} currency={currency} />
                </dd>
              </div>
            </dl>
            <span className="text-xs text-muted-foreground">
              {monthLabel(summary.from)} a {monthLabel(summary.to)}: tu gasto {pct(summary.paidPct)}
              , la inflación {pct(summary.inflationPct)}.
            </span>
          </>
        ) : (
          <span className="text-xs text-muted-foreground">
            Hacen falta dos meses con gasto y con IPC publicado para comparar
            {lastIpc ? ` (IPC hasta ${lastIpc})` : ''}.
          </span>
        )}
        <div className="flex gap-3 text-xs text-muted-foreground">
          {Object.entries(config).map(([key, c]) => (
            <span key={c.label} className="flex items-center gap-1.5">
              <LineKey color={c.color} dashed={key === 'withInflation'} />
              {c.label}
            </span>
          ))}
        </div>
      </div>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <LineChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip
              cursor={{ strokeDasharray: '3 3' }}
              content={monthTooltip(config, currency, ['withInflation'])}
            />
            <Line
              {...chartMotion}
              dataKey="withInflation"
              type="monotone"
              stroke="var(--color-withInflation)"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              connectNulls={false}
            />
            <Line
              {...chartMotion}
              dataKey="paid"
              type="monotone"
              stroke="var(--color-paid)"
              strokeWidth={2}
              dot={{ r: 3 }}
              connectNulls={false}
            />
          </LineChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

// --- Salario real: pesos y dólares del día de cobro contra la inflación

/** Diferencia en puntos porcentuales entre dos variaciones; null si falta alguna. */
const pointsOver = (a: string | undefined, b: string | null | undefined) =>
  a === undefined || b == null ? null : Number(a) - Number(b);

function SalaryVerdict({
  label,
  hint,
  points,
  detail,
  unit = 'puntos',
}: {
  label: string;
  hint: string;
  points: number | null;
  detail?: string;
  unit?: string;
}) {
  return (
    <div className="grid gap-0.5" title={hint}>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span
        className={cn(
          'text-lg font-medium tabular-nums',
          points === null
            ? 'text-muted-foreground'
            : points >= 0
              ? 'text-positive'
              : 'text-negative',
        )}
      >
        {points === null
          ? '—'
          : `${points > 0 ? '+' : ''}${points.toFixed(1).replace('.', ',')} ${unit}`}
      </span>
      {detail && <span className="text-xs text-muted-foreground">{detail}</span>}
    </div>
  );
}

function RealSalary({ ctx }: { ctx: CardContext }) {
  const title = DASHBOARD_CARDS.real_salary.title;
  const [year, setYear] = useState(() => Number(ctx.to.slice(0, 4)));
  // Siempre la categoría de salario: solo se elige el año.
  const { data } = useQuery(realSalaryQuery({ year }));
  const action = (
    <YearPicker value={year} options={yearOptions(data?.firstYear, year)} onChange={setYear} />
  );
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title}>
        {action}
        <Loading variant="bars" />
      </CardFrame>
    );
  if (!data.categoryId)
    return (
      <CardFrame title={title}>
        {action}
        <Empty>No hay una categoría de salario para calcular</Empty>
      </CardFrame>
    );
  const paid = data.months.filter((m) => m.ars !== null);
  if (paid.length === 0)
    return (
      <CardFrame title={title}>
        {action}
        <Empty>Sin cobros en esta categoría este año</Empty>
      </CardFrame>
    );

  // Dólar implícito de cada mes: pesos cobrados / dólares equivalentes.
  const rate = (m: { ars: string | null; usd: string | null }) =>
    m.ars === null || m.usd === null || !Number(m.usd) ? null : Number(m.ars) / Number(m.usd);
  const base = data.months.find((m) => rate(m) !== null);
  const baseRate = base ? rate(base) : null;
  const points = data.months.map((m) => {
    const r = rate(m);
    return {
      label: monthLabel(m.month),
      ars: m.ars === null ? null : Number(m.ars),
      usd: m.usd === null ? null : Number(m.usd),
      inflation: m.withInflation === null ? null : Number(m.withInflation),
      // Lo que cobrarías si tu primer salario hubiera seguido al dólar.
      dollar: base && baseRate && r ? (Number(base.ars) * r) / baseRate : null,
      rate: r,
    };
  });
  const config = {
    ars: { label: 'Cobraste', color: 'var(--chart-3)' },
    dollar: { label: 'Con el dólar', color: 'var(--chart-1)' },
    inflation: {
      label: 'Con la inflación',
      color: 'var(--chart-2)',
    },
  } satisfies ChartConfig;
  const { summary } = data;
  const lastIpc = data.lastIpcMonth ? monthLabel(data.lastIpcMonth) : null;
  const usdCount = paid.filter((m) => m.usd !== null).length;
  const avgArs = formatMoney(String(Number(data.totalArs) / paid.length), 'ARS');
  const avgUsd = usdCount > 0 ? formatMoney(String(Number(data.totalUsd) / usdCount), 'USD') : null;
  const pctText = (v: string | null | undefined) =>
    v == null ? '' : `${Number(v) > 0 ? '+' : ''}${Number(v).toFixed(1).replace('.', ',')} %`;
  const span = summary ? `${monthLabel(summary.from)} a ${monthLabel(summary.to)}` : '';
  return (
    <CardFrame title={title}>
      {action}
      <div className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 @lg:grid-cols-4">
          <div className="grid gap-0.5" title="Suma de los cobros del año en pesos.">
            <span className="text-xs text-muted-foreground">Cobrado en {data.year}</span>
            <span className="text-lg font-medium tabular-nums">
              {formatMoney(data.totalArs, 'ARS')}
            </span>
            <span className="text-xs text-muted-foreground">Promedio {avgArs} por mes</span>
          </div>
          <div
            className="grid gap-0.5"
            title="Cada cobro dividido por el dólar oficial (venta) del día en que lo cobraste."
          >
            <span className="text-xs text-muted-foreground">Equivale a</span>
            <span className="text-lg font-medium tabular-nums">
              {formatMoney(data.totalUsd, 'USD')}
            </span>
            {avgUsd && (
              <span className="text-xs text-muted-foreground">Promedio {avgUsd} por mes</span>
            )}
          </div>
          <SalaryVerdict
            label="Contra la inflación"
            hint="Cuánto subió tu salario en pesos menos cuánto subieron los precios, del primer al último mes con cobro e IPC publicado. Positivo: le ganaste a la inflación."
            points={pointsOver(summary?.arsPct, summary?.inflationPct)}
            detail={
              summary
                ? `Salario ${pctText(summary.arsPct)} · precios ${pctText(summary.inflationPct)}`
                : undefined
            }
          />
          <SalaryVerdict
            label="Contra el dólar"
            hint="Cuánto subió o bajó tu salario medido en dólares oficiales del día de cobro, del primer al último mes comparable."
            points={summary?.usdPct == null ? null : Number(summary.usdPct)}
            detail={summary?.usdPct == null ? undefined : `En dólares, ${span}`}
            unit="%"
          />
        </div>
        <span className="text-xs text-muted-foreground">
          Solo cuenta lo que cargaste en la categoría Salario.
        </span>
        {!summary && (
          <span className="text-xs text-muted-foreground">
            Hacen falta dos meses con cobro y con IPC publicado para comparar
            {lastIpc ? ` (IPC hasta ${lastIpc})` : ''}.
          </span>
        )}
        <div className="flex gap-3 text-xs text-muted-foreground">
          {Object.entries(config).map(([key, c]) => (
            <span key={c.label} className="flex items-center gap-1.5">
              <LineKey color={c.color} dashed={key === 'inflation' || key === 'dollar'} />
              {c.label}
            </span>
          ))}
        </div>
      </div>
      <div className="grid min-h-0 flex-1">
        <div className="min-h-32">
          <ChartContainer config={config} className="aspect-auto h-full w-full">
            <ComposedChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
              <CartesianGrid vertical={false} />
              <XAxis {...monthAxis} />
              <YAxis {...yAxisProps} />
              <ChartTooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={
                  <ChartTooltipContent
                    hideIndicator
                    formatter={(value, name, item) => {
                      const dashed = name === 'inflation' || name === 'dollar';
                      const ars = formatMoney(String(value), 'ARS');
                      const usd =
                        name === 'dollar'
                          ? `US$ 1 = ${formatMoney(String(item.payload.rate ?? 0), 'ARS')}`
                          : name === 'inflation' || item.payload.usd == null
                            ? '----'
                            : formatMoney(String(item.payload.usd), 'USD');
                      return (
                        // Columnas fijas: marca, nombre, pesos y dólares alineados en todas las filas.
                        <span className="grid w-full grid-cols-[1rem_8.5rem_7rem_9.5rem] items-center gap-x-2 whitespace-nowrap">
                          <span className="flex justify-center">
                            {dashed ? (
                              <LineKey color={item.color} dashed />
                            ) : (
                              <span
                                aria-hidden
                                className="h-2 w-4 rounded-sm"
                                style={{ background: item.color }}
                              />
                            )}
                          </span>
                          <span className="text-muted-foreground">
                            {config[name as keyof typeof config]?.label}
                          </span>
                          <span className="text-right font-medium tabular-nums">{ars}</span>
                          <span className="text-right font-medium tabular-nums">{usd}</span>
                        </span>
                      );
                    }}
                  />
                }
              />
              <Bar
                dataKey="ars"
                fill="var(--color-ars)"
                fillOpacity={0.85}
                radius={[3, 3, 0, 0]}
                isAnimationActive={false}
              />
              <Line
                {...chartMotion}
                dataKey="dollar"
                type="monotone"
                stroke="var(--color-dollar)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                dot={false}
                connectNulls={false}
              />
              <Line
                {...chartMotion}
                dataKey="inflation"
                type="monotone"
                stroke="var(--color-inflation)"
                strokeWidth={1.5}
                strokeDasharray="4 3"
                dot={false}
                connectNulls={false}
              />
            </ComposedChart>
          </ChartContainer>
        </div>
      </div>
    </CardFrame>
  );
}

// --- Plazos fijos (no dependen del período: muestran lo que hay hoy)

// --- Gastos con tarjeta por meses: el rango de meses se elige dentro de cada card

/** Meses para elegir, del más nuevo al más viejo: hasta cinco años atrás, o lo que pida el rango. */
function monthOptions(range: { from: string; to: string }) {
  const now = new Date();
  const thisMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const last = range.to > thisMonth ? range.to : thisMonth;
  const fiveYearsBack = shiftMonth(last, -59);
  const first = range.from < fiveYearsBack ? range.from : fiveYearsBack;
  const options: string[] = [];
  for (let m = last; m >= first; m = shiftMonth(m, -1)) options.push(m);
  return options;
}

const monthShort = (month: string) => `${monthLabel(month)} ${month.slice(2, 4)}`;

function MonthRangePicker({
  value,
  onChange,
}: {
  value: { from: string; to: string };
  onChange: (value: { from: string; to: string }) => void;
}) {
  const options = monthOptions(value);
  const select = (label: string, month: string, pick: (m: string) => void) => (
    <Select value={month} onValueChange={pick}>
      <SelectTrigger size="sm" aria-label={label} className="w-28">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((m) => (
          <SelectItem key={m} value={m}>
            {monthShort(m)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
  return (
    <div className="flex items-center gap-1.5">
      {select('Desde', value.from, (m) => onChange({ from: m, to: m > value.to ? m : value.to }))}
      <span className="text-xs text-muted-foreground">a</span>
      {select('Hasta', value.to, (m) => onChange({ from: m < value.from ? m : value.from, to: m }))}
    </div>
  );
}

function useCardSpending(ctx: CardContext) {
  const [range, setRange] = useState(() => cardSpendingRange(ctx));
  const query = useQuery(cardSpendingQuery({ currency: ctx.currency, convert: 'false', ...range }));
  return { range, setRange, data: query.data };
}

const CARD_SPENDING_HINT =
  'Consumos con tarjeta de crédito menos las anulaciones. Cuentan cuando se hacen, no cuando se paga el resumen.';

/** Gastos con tarjeta de cada mes del rango elegido, en barras. */
function CardSpendingByMonth({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const title = DASHBOARD_CARDS.card_spending_by_month.title;
  const { range, setRange, data } = useCardSpending(ctx);
  const picker = <MonthRangePicker value={range} onChange={setRange} />;
  const chartMotion = useChartEntrance(!!data);
  if (!data)
    return (
      <CardFrame title={title}>
        {picker}
        <Loading variant="bars" />
      </CardFrame>
    );
  if (data.categories.length === 0)
    return (
      <CardFrame title={title}>
        {picker}
        <Empty>Sin gastos con tarjeta</Empty>
      </CardFrame>
    );
  const points = data.months.map((m) => ({ label: monthShort(m.month), spent: Number(m.spent) }));
  const total = points.reduce((s, p) => s + p.spent, 0);
  const config = {
    spent: { label: 'Gastos con tarjeta', color: 'var(--negative)' },
  } satisfies ChartConfig;
  return (
    <CardFrame title={title}>
      {picker}
      <span className="text-figure" title={CARD_SPENDING_HINT}>
        <Money amount={total} currency={currency} />
      </span>
      <ChartArea>
        <ChartContainer config={config} className="aspect-auto h-full w-full">
          <BarChart data={points} margin={{ left: 4, right: 4, top: 4 }}>
            <CartesianGrid vertical={false} />
            <XAxis {...monthAxis} />
            <YAxis {...yAxisProps} />
            <ChartTooltip cursor={false} content={monthTooltip(config, currency)} />
            <Bar
              {...chartMotion}
              dataKey="spent"
              fill="var(--color-spent)"
              radius={[3, 3, 3, 3]}
              maxBarSize={22}
            />
          </BarChart>
        </ChartContainer>
      </ChartArea>
    </CardFrame>
  );
}

/** Gastos con tarjeta del rango elegido, por categoría: el mismo ranking que los gastos del período. */
function CardSpendingByCategory({ ctx }: { ctx: CardContext }) {
  const { currency } = ctx;
  const title = DASHBOARD_CARDS.card_spending_by_category.title;
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { range, setRange, data } = useCardSpending(ctx);
  const picker = <MonthRangePicker value={range} onChange={setRange} />;
  if (!data)
    return (
      <CardFrame title={title}>
        {picker}
        <Loading variant="list" />
      </CardFrame>
    );
  const rows = data.categories.map((c) => ({ ...c, type: 'expense' as const }));
  return (
    <CardFrame title={title}>
      {picker}
      <div data-autofit className="grid min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        <CategoryRanking type="expense" rows={rows} categories={categories} currency={currency} />
      </div>
    </CardFrame>
  );
}

function FixedDepositsNote({ excluded }: { excluded: number }) {
  if (!excluded) return null;
  return (
    <p className="text-xs text-muted-foreground">
      {excluded} sin convertir: falta la cotización del dólar.
    </p>
  );
}

function FixedDepositsTotal({ data, currency }: CardContext) {
  const { data: settings } = useQuery(settingsQuery);
  if (!data) return <Loading variant="list" />;
  const { items, excluded } = data.fixedDeposits;
  const total = items.reduce((s, i) => s + Number(i.value), 0);
  const interest = items.reduce((s, i) => s + Number(i.interest), 0);
  const overdue = items.filter((i) => i.status === 'vencido').length;
  return (
    <CardFrame title={DASHBOARD_CARDS.fixed_deposits_total.title}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">Todavía no tenés plazos fijos vigentes.</p>
      ) : (
        <div className="grid gap-2">
          <span className="text-figure tabular-nums @max-xl:text-xl">
            {formatMoney(String(total), currency)}
          </span>
          <p className="text-sm text-muted-foreground tabular-nums">
            Interés devengado: {formatMoney(String(interest), currency)}
            {settings?.includeAccruedInterest === false && ' (no suma)'} · {items.length}{' '}
            {items.length === 1 ? 'plazo' : 'plazos'}
            {overdue > 0 && ` · ${overdue} vencido${overdue === 1 ? '' : 's'} sin cobrar`}
          </p>
        </div>
      )}
      <FixedDepositsNote excluded={excluded} />
    </CardFrame>
  );
}

function FixedDepositsUpcoming({ data, currency }: CardContext) {
  if (!data) return <Loading variant="list" />;
  const { items, excluded } = data.fixedDeposits;
  return (
    <CardFrame title={DASHBOARD_CARDS.fixed_deposits_upcoming.title}>
      {items.length === 0 ? (
        <p className="text-sm text-muted-foreground">No hay vencimientos por delante.</p>
      ) : (
        <ul className="grid gap-2.5 text-sm">
          {items.slice(0, 6).map((i) => (
            <li key={i.id} className="grid gap-0.5">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate">
                  <span aria-hidden>{i.bankEmoji} </span>
                  {i.bankName}
                </span>
                <span className="shrink-0 font-medium tabular-nums">
                  {formatMoney(i.value, currency)}
                </span>
              </span>
              <span className="text-xs text-muted-foreground">
                {dateLabel(i.maturityDate)} ·{' '}
                {i.status === 'vencido'
                  ? 'vencido, sin cobrar'
                  : i.daysLeft === 0
                    ? 'vence hoy'
                    : `faltan ${i.daysLeft} ${i.daysLeft === 1 ? 'día' : 'días'}`}
              </span>
            </li>
          ))}
        </ul>
      )}
      <FixedDepositsNote excluded={excluded} />
    </CardFrame>
  );
}

function FixedDepositsByBank({ data, currency }: CardContext) {
  if (!data) return <Loading variant="list" />;
  const { items, excluded } = data.fixedDeposits;
  const byBank = Object.values(
    items.reduce<Record<string, { name: string; emoji: string; value: number }>>((acc, i) => {
      const row = acc[i.bankName] ?? { name: i.bankName, emoji: i.bankEmoji, value: 0 };
      row.value += Number(i.value);
      acc[i.bankName] = row;
      return acc;
    }, {}),
  ).sort((a, b) => b.value - a.value);
  const max = Math.max(0, ...byBank.map((b) => b.value));
  return (
    <CardFrame title={DASHBOARD_CARDS.fixed_deposits_by_bank.title}>
      {byBank.length === 0 ? (
        <p className="text-sm text-muted-foreground">Sin plazos fijos para repartir.</p>
      ) : (
        <ul className="grid gap-3 text-sm">
          {byBank.map((b) => (
            <li key={b.name} className="grid gap-1">
              <span className="flex justify-between gap-3">
                <span className="truncate">
                  <span aria-hidden>{b.emoji} </span>
                  {b.name}
                </span>
                <span className="tabular-nums">{formatMoney(String(b.value), currency)}</span>
              </span>
              <span className="h-1.5 rounded-full bg-muted">
                <GrowBar
                  className="block h-full rounded-full bg-primary"
                  width={`${max ? (b.value / max) * 100 : 0}%`}
                />
              </span>
            </li>
          ))}
        </ul>
      )}
      <FixedDepositsNote excluded={excluded} />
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
    case 'expense_by_category':
      return <ByCategory type="expense" ctx={ctx} />;
    case 'income_by_category':
      return <ByCategory type="income" ctx={ctx} />;
    case 'activity_heatmap':
      return <Heatmap {...ctx} />;
    case 'cards_vs_limit':
      return <CardsVsLimit {...ctx} />;
    case 'income_only':
      return <OnlyType type="income" ctx={ctx} />;
    case 'expense_only':
      return <OnlyType type="expense" ctx={ctx} />;
    case 'income_total':
      return <OnlyType type="income" ctx={ctx} chart={false} />;
    case 'expense_total':
      return <OnlyType type="expense" ctx={ctx} chart={false} />;
    case 'income_donut':
      return <Donut type="income" ctx={ctx} />;
    case 'expense_donut':
      return <Donut type="expense" ctx={ctx} />;
    case 'net_by_month':
      return <NetByMonth ctx={ctx} />;
    case 'income_vs_expense_by_month':
      return <IncomeVsExpenseByMonth ctx={ctx} />;
    case 'monthly_table':
      return <MonthlyTable ctx={ctx} />;
    case 'capital_evolution':
      return <CapitalEvolution ctx={ctx} />;
    case 'capital_monthly':
      return <CapitalMonthly {...ctx} />;
    case 'category_evolution':
      return <CategoryEvolution ctx={ctx} />;
    case 'real_salary':
      return <RealSalary ctx={ctx} />;
    case 'category_vs_inflation':
      return <CategoryVsInflation ctx={ctx} />;
    case 'card_spending_by_month':
      return <CardSpendingByMonth ctx={ctx} />;
    case 'card_spending_by_category':
      return <CardSpendingByCategory ctx={ctx} />;
    case 'fixed_deposits_total':
      return <FixedDepositsTotal {...ctx} />;
    case 'fixed_deposits_upcoming':
      return <FixedDepositsUpcoming {...ctx} />;
    case 'fixed_deposits_by_bank':
      return <FixedDepositsByBank {...ctx} />;
  }
}
