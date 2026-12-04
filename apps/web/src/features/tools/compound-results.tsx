import type { CompoundInterestSimulation, Currency } from '@monetro/shared';
import { Info } from '@/components/icons';
import { type ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from 'recharts';
import { Money } from '@/components/money';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { formatDate, formatMoney, fromDateInput } from '@/lib/format';
import { cn } from '@/lib/utils';

const shortDate = (date: string) => formatDate(fromDateInput(date));

const config = {
  value: { label: 'Con reinversión', color: 'var(--chart-1)' },
  valueWithoutReinvestment: { label: 'Sin reinversión', color: 'var(--muted-foreground)' },
  principal: { label: 'Capital', color: 'var(--muted-foreground)' },
  interest: { label: 'Interés del año', color: 'var(--chart-1)' },
  cumulative: { label: 'Acumulado', color: 'var(--chart-2)' },
} satisfies ChartConfig;

const axisProps = {
  tickLine: false,
  axisLine: false,
  tickMargin: 8,
  minTickGap: 24,
} as const;

/** Ejes: número entero hasta el millón (con rangos chicos, la forma compacta repite valores), compacto después. */
const axisMoney = (v: number) =>
  new Intl.NumberFormat('es-AR', {
    notation: Math.abs(v) >= 1_000_000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(v) >= 1_000_000 ? 1 : 0,
  }).format(v);

/** KPIs y gráficos. Todo sale de la respuesta de la API. */
/** KPIs: se adaptan al ancho de la columna y los montos no se cortan. */
export function CompoundKpis({ simulation }: { simulation: CompoundInterestSimulation }) {
  const { currency } = simulation;
  return (
    <>
      {/* Seis cards en 2 columnas siempre (tres filas). content-start evita que las filas se estiren. */}
      <div className="grid grid-cols-2 content-start gap-3">
        <Kpi label="Capital inicial" hint="El monto que colocás al arrancar.">
          <Money amount={simulation.principal} currency={currency} />
        </Kpi>
        <Kpi
          label="Capital final"
          hint="Capital más intereses al final del plazo, con reinversión."
          tone="primary"
        >
          <Money amount={simulation.finalValue} currency={currency} />
        </Kpi>
        <Kpi label="Intereses ganados" hint="Lo que suma el plazo con reinversión." tone="positive">
          <Money amount={simulation.totalInterest} currency={currency} signed />
        </Kpi>
        <Kpi
          label="TEA equivalente"
          hint={`Lo que rinde en un año con ${simulation.timesPerYear} capitalizaciones por año: (1 + TNA / ${simulation.timesPerYear})^${simulation.timesPerYear} − 1.`}
        >
          <span className="tabular-nums">{simulation.effectiveAnnualRate}%</span>
        </Kpi>
        <Kpi
          label="Rendimiento total"
          hint="Intereses ganados sobre el capital inicial, con reinversión. Sirve para comparar plazos de distinto monto."
        >
          <span className="tabular-nums">
            {((Number(simulation.totalInterest) / Number(simulation.principal)) * 100).toFixed(2)}%
          </span>
        </Kpi>
        <Kpi
          label="Ganancia por reinvertir"
          hint="Diferencia entre reinvertir y retirar el interés en cada período."
          tone="positive"
        >
          <Money amount={simulation.reinvestmentGain} currency={currency} signed />
        </Kpi>
      </div>
    </>
  );
}

/** Gráficos a ancho completo: evolución, intereses por año y comparación con y sin reinversión. */
export function CompoundCharts({ simulation }: { simulation: CompoundInterestSimulation }) {
  const { currency } = simulation;
  const monthly = simulation.monthly.map((m) => ({
    date: m.date,
    label: shortDate(m.date),
    value: Number(m.value),
    valueWithoutReinvestment: Number(m.valueWithoutReinvestment),
    principal: Number(simulation.principal),
  }));

  // Barras de intereses: por año si el plazo pasa de 12 meses, por mes si pasa de 1 y por día si no.
  // La línea es el interés acumulado con reinversión hasta cada barra.
  const granularity = simulation.months > 12 ? 'year' : simulation.months > 1 ? 'month' : 'day';
  const bars: { label: string; interest: number; cumulative: number }[] =
    granularity === 'year'
      ? simulation.years.map((y) => ({
          label: `Año ${y.n}`,
          interest: Number(y.interest),
          cumulative: Number(y.endCapital) - Number(simulation.principal),
        }))
      : granularity === 'month'
        ? simulation.monthly.slice(1).map((m) => ({
            label: shortDate(m.date),
            interest: Number(m.monthInterest),
            cumulative: Number(m.interest),
          }))
        : simulation.daily.slice(1).map((d) => ({
            label: shortDate(d.date),
            interest: Number(d.dayInterest),
            cumulative: Number(d.interest),
          }));
  const barsTitle = {
    year: 'Intereses por año y acumulados',
    month: 'Intereses por mes y acumulados',
    day: 'Intereses por día y acumulados',
  }[granularity];

  return (
    <>
      <div className="grid gap-4 md:grid-cols-2">
        <ChartCard title="Evolución del capital" className="md:col-span-2">
          <ChartContainer config={config} className="aspect-auto h-[260px] w-full">
            <AreaChart data={monthly} margin={{ left: 4, right: 4, top: 8 }}>
              <defs>
                <linearGradient id="sim-fill-value" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.22} />
                  <stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis
                domain={['auto', 'auto']}
                tickLine={false}
                axisLine={false}
                width={56}
                tickCount={4}
                tickFormatter={axisMoney}
              />
              <ChartTooltip content={moneyTooltip(currency)} />
              <Line
                dataKey="principal"
                type="monotone"
                stroke="var(--color-principal)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
              <Area
                dataKey="value"
                type="monotone"
                stroke="var(--color-value)"
                strokeWidth={2}
                fill="url(#sim-fill-value)"
                dot={false}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard title={barsTitle}>
          <ChartContainer config={config} className="aspect-auto h-[240px] w-full">
            <ComposedChart data={bars} margin={{ left: 4, right: 4, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tickCount={4}
                tickFormatter={axisMoney}
              />
              <ChartTooltip content={moneyTooltip(currency)} />
              <Bar
                dataKey="interest"
                fill="var(--color-interest)"
                radius={4}
                isAnimationActive={false}
              />
              <Line
                dataKey="cumulative"
                type="monotone"
                stroke="var(--color-cumulative)"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
            </ComposedChart>
          </ChartContainer>
        </ChartCard>

        <ChartCard title="Con y sin reinversión">
          <ChartContainer config={config} className="aspect-auto h-[240px] w-full">
            <LineChart data={monthly} margin={{ left: 4, right: 4, top: 8 }}>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" {...axisProps} />
              <YAxis
                domain={['auto', 'auto']}
                tickLine={false}
                axisLine={false}
                width={56}
                tickCount={4}
                tickFormatter={axisMoney}
              />
              <ChartTooltip content={moneyTooltip(currency)} />
              <Line
                dataKey="value"
                type="monotone"
                stroke="var(--color-value)"
                strokeWidth={2}
                dot={false}
                isAnimationActive={false}
              />
              <Line
                dataKey="valueWithoutReinvestment"
                type="monotone"
                stroke="var(--color-valueWithoutReinvestment)"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={false}
                isAnimationActive={false}
              />
            </LineChart>
          </ChartContainer>
        </ChartCard>
      </div>
    </>
  );
}

/** Pestañas debajo del formulario: gráficos o tablas, a ancho completo. */
export function CompoundDetails({ simulation }: { simulation: CompoundInterestSimulation }) {
  return (
    <Tabs defaultValue="graficos">
      <TabsList>
        <TabsTrigger value="graficos">Gráficos</TabsTrigger>
        <TabsTrigger value="tablas">Tablas</TabsTrigger>
      </TabsList>
      <TabsContent value="graficos" className="mt-4">
        <CompoundCharts simulation={simulation} />
      </TabsContent>
      <TabsContent value="tablas" className="mt-4">
        <CompoundTables simulation={simulation} />
      </TabsContent>
    </Tabs>
  );
}

/** Tablas a ancho completo, debajo de todo: por año y mes a mes. Scroll horizontal en pantallas chicas. */
export function CompoundTables({ simulation }: { simulation: CompoundInterestSimulation }) {
  const { currency } = simulation;
  return (
    <div className="grid gap-4">
      <Card>
        <CardHeader>
          <CardTitle>Por año</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table className="min-w-[640px]">
            <TableHeader>
              <TableRow>
                <TableHead>Año</TableHead>
                <TableHead>Desde</TableHead>
                <TableHead>Hasta</TableHead>
                <TableHead className="text-right">Capital inicial</TableHead>
                <TableHead className="text-right">Interés del año</TableHead>
                <TableHead className="text-right">Capital final</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {simulation.years.map((y) => (
                <TableRow key={y.n}>
                  <TableCell>{y.n}</TableCell>
                  <TableCell>{formatDate(fromDateInput(y.startDate))}</TableCell>
                  <TableCell>{formatDate(fromDateInput(y.endDate))}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(y.startCapital, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-positive">
                    {formatMoney(y.interest, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(y.endCapital, currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mes a mes</CardTitle>
        </CardHeader>
        {/* Alto limitado con scroll propio: una tabla de 600 meses no empuja el resto de la página. */}
        <CardContent className="max-h-[520px] overflow-auto p-0">
          <Table className="min-w-[720px]">
            <TableHeader className="sticky top-0 z-10 bg-card">
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead className="text-right">Mes</TableHead>
                <TableHead className="text-right">Interés del mes</TableHead>
                <TableHead className="text-right">Interés acumulado</TableHead>
                <TableHead className="text-right">Valor con reinversión</TableHead>
                <TableHead className="text-right">Valor sin reinversión</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {simulation.monthly.map((m) => (
                <TableRow key={m.date}>
                  <TableCell>{formatDate(fromDateInput(m.date))}</TableCell>
                  <TableCell className="text-right tabular-nums">{m.months}</TableCell>
                  <TableCell className="text-right tabular-nums text-positive">
                    {formatMoney(m.monthInterest, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums text-positive">
                    {formatMoney(m.interest, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(m.value, currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {formatMoney(m.valueWithoutReinvestment, currency)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}

function Kpi({
  label,
  hint,
  tone,
  className,
  children,
}: {
  label: string;
  hint: string;
  tone?: 'primary' | 'positive';
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={cn('min-w-0 gap-2 py-4', className)}>
      <CardContent className="grid min-w-0 gap-1.5">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          {label}
          <Tooltip>
            <TooltipTrigger asChild>
              <button type="button" aria-label={`Qué es ${label}`} className="inline-flex">
                <Info className="size-3.5" />
              </button>
            </TooltipTrigger>
            <TooltipContent className="max-w-60">{hint}</TooltipContent>
          </Tooltip>
        </div>
        <div
          className={cn(
            'text-lg font-semibold whitespace-nowrap xl:text-xl',
            tone === 'primary' && 'text-primary',
          )}
        >
          {children}
        </div>
      </CardContent>
    </Card>
  );
}

function ChartCard({
  title,
  className,
  children,
}: {
  title: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Card className={className}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

/** Tooltip de montos: el nombre de la serie y el valor en la moneda de la simulación. */
function moneyTooltip(currency: Currency) {
  return (
    <ChartTooltipContent
      labelFormatter={(_, payload) => {
        const date = payload?.[0]?.payload?.date as string | undefined;
        return date ? formatDate(fromDateInput(date)) : '';
      }}
      formatter={(value, name) => (
        <span className="flex w-full justify-between gap-4">
          <span className="text-muted-foreground">
            {config[name as keyof typeof config]?.label}
          </span>
          <span className="font-medium tabular-nums">{formatMoney(String(value), currency)}</span>
        </span>
      )}
    />
  );
}
