/*
 * Dashboard — pregunta: "¿cómo vengo este mes con la plata y en qué se está yendo?"
 * Layout "classic strip" (skill dashboard-design): KPIs → gráfico que maneja el KPI elegido → rankings.
 * Comparación: mes anterior hasta el mismo día. Desvío consciente: los saldos por cuenta viven en el sidebar.
 * shortcut: vista fija; la grilla de cards configurable llega en el paso 7 y reutiliza estas piezas.
 */
import { CURRENCIES, type Currency, type TransactionType } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, CircleAlert, Plus, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { Area, AreaChart, CartesianGrid, Line, XAxis, YAxis } from 'recharts';
import { Delta } from '@/components/delta';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { currentMonth, formatMoney, formatShortDate, monthRange, shiftMonth } from '@/lib/format';
import { accountsQuery, balancesQuery, categoriesQuery, transactionsQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { cumulative, elapsedDays, expensesByCategory, total } from './stats';

const monthShort = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Intl.DateTimeFormat('es-AR', { month: 'short' })
    .format(new Date(y, m - 1, 1))
    .replace('.', '');
};
const monthLong = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const s = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(new Date(y, m - 1, 1));
  return s.charAt(0).toUpperCase() + s.slice(1);
};

export function DashboardPage() {
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const [metric, setMetric] = useState<TransactionType>('expense');
  const [currencyChoice, setCurrency] = useState<Currency | null>(null);
  const prevMonth = shiftMonth(month, -1);

  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: current = [], isPending } = useQuery(transactionsQuery(monthRange(month)));
  const { data: previous = [] } = useQuery(transactionsQuery(monthRange(prevMonth)));

  const currencies = CURRENCIES.filter((c) => accounts.some((a) => a.currency === c));
  const currency = currencyChoice ?? currencies[0] ?? 'ARS';
  const money = (n: number) => formatMoney(String(n), currency);
  const day = elapsedDays(month);
  const vs = `vs ${monthShort(prevMonth)}`;

  if (!loadingAccounts && accounts.length === 0) {
    return (
      <>
        <PageHeader title="Resumen" />
        <EmptyState
          icon={<WalletCards />}
          title="Empezá creando una cuenta"
          description="Con una cuenta ya podés cargar gastos e ingresos y ver acá cómo venís en el mes."
          action={
            <Button onClick={() => openDialog({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          }
        />
      </>
    );
  }

  const expense = total(current, currency, 'expense');
  const income = total(current, currency, 'income');
  const balance = accounts
    .filter((a) => a.currency === currency && !a.excludeFromStats)
    .reduce((sum, a) => sum + Number(balances.find((b) => b.accountId === a.id)?.balance ?? 0), 0);
  const pending = current.filter((t) => t.status === 'pending_review').length;

  return (
    <>
      <PageHeader
        title="Resumen"
        actions={
          <>
            {pending > 0 && (
              <Button
                variant="outline"
                asChild
                className="border-warning/40 text-warning hover:text-warning"
              >
                <Link to="/movimientos">
                  <CircleAlert /> {pending} {pending === 1 ? 'pendiente' : 'pendientes'}
                </Link>
              </Button>
            )}
            {currencies.length > 1 && (
              <ToggleGroup
                type="single"
                variant="outline"
                value={currency}
                onValueChange={(v) => v && setCurrency(v as Currency)}
                aria-label="Moneda"
              >
                {currencies.map((c) => (
                  <ToggleGroupItem key={c} value={c}>
                    {c}
                  </ToggleGroupItem>
                ))}
              </ToggleGroup>
            )}
            <MonthPicker value={month} onChange={setMonth} />
          </>
        }
      />

      <div className="grid gap-4">
        <Card className="grid grid-cols-2 gap-0 py-0 lg:grid-cols-4">
          <KpiTile
            label="Gastos"
            selected={metric === 'expense'}
            onSelect={() => setMetric('expense')}
            loading={isPending}
            value={<Money amount={expense} currency={currency} />}
            delta={
              <Delta
                current={expense}
                previous={total(previous, currency, 'expense', day)}
                vs={vs}
                invert
                format={money}
              />
            }
            hint={`Gastos confirmados de ${monthLong(month)}. Se comparan con ${monthLong(prevMonth)} hasta el día ${day}.`}
          />
          <KpiTile
            label="Ingresos"
            selected={metric === 'income'}
            onSelect={() => setMetric('income')}
            loading={isPending}
            value={<Money amount={income} currency={currency} />}
            delta={
              <Delta
                current={income}
                previous={total(previous, currency, 'income', day)}
                vs={vs}
                format={money}
              />
            }
            hint={`Ingresos confirmados de ${monthLong(month)}, comparados hasta el día ${day}.`}
          />
          <KpiTile
            label="Neto"
            loading={isPending}
            value={<Money amount={income - expense} currency={currency} signed />}
            delta={<span className="text-xs text-muted-foreground">ingresos − gastos</span>}
            hint="Lo que te quedó en el mes: ingresos menos gastos."
          />
          <KpiTile
            label="Saldo en cuentas"
            loading={loadingAccounts}
            value={<Money amount={balance} currency={currency} />}
            delta={
              <span className="text-xs text-muted-foreground">
                {(() => {
                  const n = accounts.filter((a) => a.currency === currency).length;
                  return `${n} ${n === 1 ? 'cuenta' : 'cuentas'} · hoy`;
                })()}
              </span>
            }
            hint="Suma de los saldos de tus cuentas en esta moneda, sin las excluidas de estadísticas."
          />
        </Card>

        <CumulativeChart
          metric={metric}
          month={month}
          prevMonth={prevMonth}
          current={cumulative(current, currency, metric, month, day)}
          previous={cumulative(previous, currency, metric, prevMonth)}
          currency={currency}
          loading={isPending}
        />

        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Gastos por categoría
              </CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1">
              {(() => {
                const rows = expensesByCategory(current, currency).slice(0, 7);
                const max = rows[0]?.amount ?? 0;
                if (isPending) return <Skeleton className="h-40" />;
                if (!rows.length)
                  return (
                    <p className="py-8 text-center text-muted-foreground">
                      Sin gastos en {monthLong(month).toLowerCase()}.
                    </p>
                  );
                return rows.map((row) => {
                  const cat = categories.find((c) => c.id === row.categoryId);
                  return (
                    <div
                      key={row.categoryId ?? 'none'}
                      className="relative flex h-11 items-center gap-3 px-1 pb-1.5"
                    >
                      <span aria-hidden className="text-base">
                        {cat?.emoji ?? '🏷️'}
                      </span>
                      <span className="flex-1 truncate">{cat?.name ?? 'Sin categoría'}</span>
                      <span className="tabular-nums">{money(row.amount)}</span>
                      <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">
                        {Math.round((100 * row.amount) / expense)}%
                      </span>
                      <span
                        aria-hidden
                        className="absolute inset-x-1 bottom-1 h-[3px] overflow-hidden rounded-full bg-border"
                      >
                        <span
                          className="absolute inset-y-0 left-0 rounded-full bg-primary/75"
                          style={{ width: `${Math.max(1.5, (100 * row.amount) / max)}%` }}
                        />
                      </span>
                    </div>
                  );
                });
              })()}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Últimos movimientos
              </CardTitle>
              <CardAction>
                <Button variant="ghost" size="sm" asChild>
                  <Link to="/movimientos">
                    Ver todos <ArrowRight />
                  </Link>
                </Button>
              </CardAction>
            </CardHeader>
            <CardContent className="grid gap-1">
              {isPending ? (
                <Skeleton className="h-40" />
              ) : current.length === 0 ? (
                <div className="grid justify-items-center gap-3 py-6">
                  <p className="text-muted-foreground">
                    Sin movimientos en {monthLong(month).toLowerCase()}.
                  </p>
                  <Button size="sm" onClick={() => openDialog({ kind: 'transaction' })}>
                    <Plus /> Nuevo movimiento
                  </Button>
                </div>
              ) : (
                current.slice(0, 6).map((t) => {
                  const cat = categories.find((c) => c.id === t.categoryId);
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => openDialog({ kind: 'transaction', transaction: t })}
                      className="-mx-2 flex h-11 items-center gap-3 rounded-lg px-2 text-left hover:bg-muted/60 focus-visible:bg-muted/60 focus-visible:outline-none"
                    >
                      <span aria-hidden className="text-base">
                        {cat?.emoji ?? (t.type === 'income' ? '💰' : '🧾')}
                      </span>
                      <span className="flex-1 truncate">{t.description}</span>
                      {t.status === 'pending_review' && (
                        <span
                          className="size-1.5 rounded-full bg-warning"
                          title="Pendiente de revisar"
                        />
                      )}
                      <span className="text-xs text-muted-foreground">
                        {formatShortDate(t.occurredAt)}
                      </span>
                      <span
                        className={cn(
                          'w-28 text-right tabular-nums',
                          t.type === 'income' && 'text-positive',
                        )}
                      >
                        {t.type === 'income' ? '+' : '−'}
                        {formatMoney(t.amount, t.currency)}
                      </span>
                    </button>
                  );
                })
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function KpiTile({
  label,
  value,
  delta,
  hint,
  selected,
  onSelect,
  loading,
}: {
  label: string;
  value: React.ReactNode;
  delta: React.ReactNode;
  hint: string;
  selected?: boolean;
  onSelect?: () => void;
  loading?: boolean;
}) {
  const content = (
    <div
      className={cn(
        'grid h-full gap-1 rounded-lg px-4 py-3 transition-colors',
        selected && 'bg-primary/[.07] ring-1 ring-primary/25 ring-inset',
        onSelect && !selected && 'group-hover:bg-muted/60',
      )}
    >
      <span
        className={cn(
          'text-sm',
          selected ? 'font-medium text-foreground' : 'text-muted-foreground',
        )}
      >
        {label}
      </span>
      {loading ? (
        <Skeleton className="h-8 w-32" />
      ) : (
        <span className="text-[28px] leading-tight font-semibold tracking-[-.03em] tabular-nums">
          {value}
        </span>
      )}
      <span>{delta}</span>
    </div>
  );
  const cell =
    'group border-b border-r p-2 text-left last:border-r-0 lg:border-b-0 [&:nth-child(2)]:max-lg:border-r-0';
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
      {content}
    </button>
  ) : (
    <div title={hint} className={cell}>
      {content}
    </div>
  );
}

function CumulativeChart({
  metric,
  month,
  prevMonth,
  current,
  previous,
  currency,
  loading,
}: {
  metric: TransactionType;
  month: string;
  prevMonth: string;
  current: (number | null)[];
  previous: (number | null)[];
  currency: Currency;
  loading: boolean;
}) {
  const data = current.map((v, i) => ({ day: i + 1, actual: v, anterior: previous[i] ?? null }));
  const config = {
    actual: { label: monthLong(month), color: 'var(--chart-1)' },
    anterior: { label: monthLong(prevMonth), color: 'var(--chart-2)' },
  } satisfies ChartConfig;
  const compact = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {metric === 'expense' ? 'Gastos' : 'Ingresos'} acumulados en el mes
        </CardTitle>
        <CardAction className="flex items-center gap-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-3 rounded bg-chart-1" /> {monthLong(month)}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="h-0 w-3 border-t border-dashed border-chart-2" />{' '}
            {monthLong(prevMonth)}
          </span>
        </CardAction>
      </CardHeader>
      <CardContent>
        {loading ? (
          <Skeleton className="h-64" />
        ) : (
          <ChartContainer config={config} className="aspect-auto h-64 w-full">
            <AreaChart data={data} margin={{ left: 4, right: 4, top: 8 }}>
              <defs>
                <linearGradient id="fill-actual" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-actual)" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="var(--color-actual)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="day"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                ticks={[1, 8, 15, 22, data.length]}
              />
              <YAxis
                orientation="right"
                tickLine={false}
                axisLine={false}
                width={48}
                tickCount={4}
                tickFormatter={(v: number) => compact.format(v)}
              />
              <ChartTooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, p) => `Día ${p?.[0]?.payload?.day ?? ''}`}
                    formatter={(value, name) => (
                      <span className="flex w-full justify-between gap-4">
                        <span className="text-muted-foreground">
                          {config[name as keyof typeof config].label}
                        </span>
                        <span className="font-medium tabular-nums">
                          {formatMoney(String(value), currency)}
                        </span>
                      </span>
                    )}
                  />
                }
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
                connectNulls={false}
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
