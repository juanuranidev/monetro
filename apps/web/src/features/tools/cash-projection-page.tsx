import {
  amountSchema,
  CASH_EXTRA_LABELS,
  CURRENCIES,
  type CashEvent,
  type CashEventKind,
  type CashExtra,
  type CashProjection,
  type CashProjectionMonth,
  type Currency,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { type ReactNode, useEffect, useMemo, useState } from 'react';
import { Area, AreaChart, CartesianGrid, ReferenceLine, XAxis, YAxis } from 'recharts';
import { ChevronRight, Info, Plus, RotateCcw, Timeline, Trash2 } from '@/components/icons';
import { FormField } from '@/components/form-field';
import { Money } from '@/components/money';
import { EmptyState, PageHeader } from '@/components/page-header';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Card, CardAction, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from '@/components/ui/chart';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { FormError } from '@/features/auth/auth-card';
import { PageTutorial } from '@/features/tutorial/page-tutorial';
import { formatDate, formatMoney, fromDateInput, normalizeAmount } from '@/lib/format';
import {
  type CashProjectionParams,
  cashProjectionQuery,
  recurringExpensesQuery,
} from '@/lib/queries';
import { cn } from '@/lib/utils';

const STORAGE_KEY = 'monetro.cash-projection';
const MONTH_CHOICES = [3, 6, 12, 24] as const;

type Extra = CashExtra & { id: string };
type Assumptions = Omit<CashProjectionParams, 'extras'> & { extras: Extra[] };

const DEFAULTS: Assumptions = {
  currency: 'ARS',
  months: 6,
  salary: '',
  otherExpenses: '',
  extras: [],
  skipRecurring: [],
};

function load(): Assumptions {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null');
    if (!saved) return DEFAULTS;
    const merged = { ...DEFAULTS, ...saved } as Assumptions;
    // Lo guardado con otra versión: solo se conservan los extras de un tipo válido.
    return {
      ...merged,
      extras: merged.extras.filter((e) => CASH_EXTRA_LABELS.includes(e.label)),
      skipRecurring: Array.isArray(merged.skipRecurring) ? merged.skipRecurring : [],
    };
  } catch {
    return DEFAULTS;
  }
}

const monthLabel = (month: string) =>
  new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${month}-01T12:00:00Z`),
  );
const monthShort = (month: string) =>
  new Intl.DateTimeFormat('es-AR', { month: 'short', year: '2-digit', timeZone: 'UTC' })
    .format(new Date(`${month}-01T12:00:00Z`))
    .replace('.', '');
const dayLabel = (date: string) => formatDate(fromDateInput(date));
const axisMoney = (v: number) =>
  new Intl.NumberFormat('es-AR', {
    notation: Math.abs(v) >= 1_000_000 ? 'compact' : 'standard',
    maximumFractionDigits: Math.abs(v) >= 1_000_000 ? 1 : 0,
  }).format(v);

/** Un monto escrito a mano: vacío, o un decimal válido ya normalizado; si no, `null`. */
const parseAmount = (raw: string) => {
  if (!raw.trim()) return '';
  const parsed = amountSchema.safeParse(normalizeAmount(raw));
  return parsed.success ? parsed.data : null;
};

/** Pantalla de la proyección de caja. Los supuestos viven en este navegador; el cálculo es de la API. */
export function CashProjectionPage() {
  return (
    <>
      <PageTutorial tutorial="proyeccion-de-caja" />
      <PageHeader
        title="Proyección de caja"
        description="Cuánta plata vas a tener en los próximos meses, según lo que cobrás y lo que pagás. No guarda nada: cambiá los datos y se recalcula."
      />
      <CashProjectionTool />
    </>
  );
}

function CashProjectionTool() {
  const [a, setA] = useState<Assumptions>(load);
  const set = (changes: Partial<Assumptions>) => setA((prev) => ({ ...prev, ...changes }));
  useEffect(() => localStorage.setItem(STORAGE_KEY, JSON.stringify(a)), [a]);

  const salary = parseAmount(a.salary);
  const other = parseAmount(a.otherExpenses);
  const extrasValid = a.extras.every(
    (e) => amountSchema.safeParse(normalizeAmount(e.amount)).success,
  );
  const valid = salary !== null && other !== null && extrasValid;
  const params = useMemo<CashProjectionParams>(
    () => ({
      currency: a.currency,
      months: a.months,
      salary: salary ?? '',
      otherExpenses: other ?? '',
      extras: a.extras
        .filter((e) => amountSchema.safeParse(normalizeAmount(e.amount)).success)
        .map(({ month, amount, label }) => ({
          month,
          amount: String(normalizeAmount(amount)),
          label,
        })),
      skipRecurring: a.skipRecurring,
    }),
    [a, salary, other],
  );
  const debounced = useDebounced(params, 400);
  const { data, error } = useQuery({ ...cashProjectionQuery(debounced), enabled: valid });
  const { data: recurring = [] } = useQuery(recurringExpensesQuery);

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Card data-tutorial="cash-assumptions" className="h-fit">
        <CardHeader>
          <CardTitle>Tus datos</CardTitle>
          <CardAction>
            <Button variant="ghost" size="sm" onClick={() => setA(DEFAULTS)}>
              <RotateCcw /> Restablecer
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent className="grid gap-6">
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              label="Moneda"
              value={a.currency}
              onChange={(v) => set({ currency: (v ?? 'ARS') as Currency })}
              options={CURRENCIES.map((c) => ({ value: c, label: c }))}
            />
            <SelectField
              label="Cuántos meses"
              value={String(a.months)}
              onChange={(v) => set({ months: Number(v ?? 6) })}
              options={MONTH_CHOICES.map((m) => ({ value: String(m), label: `${m} meses` }))}
            />
          </div>

          <Section title="Lo que cobrás" hint="Tu sueldo se repite todos los meses.">
            <FormField
              label="Sueldo por mes"
              inputMode="decimal"
              placeholder={
                data?.salary.average
                  ? `Promedio de tus cobros: ${formatMoney(data.salary.average, data.currency)}`
                  : 'Escribí tu sueldo'
              }
              value={a.salary}
              error={salary === null ? 'Ingresá un monto válido' : undefined}
              onChange={(e) => set({ salary: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Si lo dejás vacío se usa el promedio de tus ingresos de categoría «Salario» de este
              año.
            </p>
            <ExtrasEditor
              extras={a.extras}
              onChange={(extras) => set({ extras })}
              startMonth={data?.today.slice(0, 7)}
              months={a.months}
              salary={data?.salary.used}
            />
          </Section>

          <Section title="Lo que pagás" hint="Se descuenta todos los meses.">
            <RecurringPicker
              items={recurring.filter(
                (r) => !r.endPeriod || r.endPeriod >= (data?.today.slice(0, 7) ?? ''),
              )}
              skipped={a.skipRecurring}
              onChange={(skipRecurring) => set({ skipRecurring })}
            />
            <FormField
              label="Otros gastos por mes"
              inputMode="decimal"
              placeholder="0"
              value={a.otherExpenses}
              error={other === null ? 'Ingresá un monto válido' : undefined}
              onChange={(e) => set({ otherExpenses: e.target.value })}
            />
            <p className="text-xs text-muted-foreground">
              Para lo que no es fijo: comida, salidas, etc. El resumen de la tarjeta se descuenta
              con lo que ya consumiste.
            </p>
          </Section>
        </CardContent>
      </Card>

      <div data-tutorial="cash-results" className="grid min-w-0 content-start gap-6">
        <FormError error={error} />
        {data ? (
          <Results data={data} />
        ) : valid ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
              Calculando…
            </CardContent>
          </Card>
        ) : (
          <EmptyState
            icon={<Timeline />}
            title="Revisá los montos"
            description="Alguno de los datos no es un número válido."
          />
        )}
      </div>
    </div>
  );
}

function Section({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <section className="grid gap-3 border-t pt-5">
      <div>
        <h3 className="text-sm font-medium">{title}</h3>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      {children}
    </section>
  );
}

function useDebounced<T>(value: T, ms: number) {
  const [state, setState] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setState(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return state;
}

/** Los gastos recurrentes, tildados por defecto: destildá los que no querés contar. */
function RecurringPicker({
  items,
  skipped,
  onChange,
}: {
  items: { id: string; name: string; amount: string; currency: Currency; dayOfMonth: number }[];
  skipped: string[];
  onChange: (skipped: string[]) => void;
}) {
  if (items.length === 0)
    return (
      <p className="text-xs text-muted-foreground">
        No tenés gastos fijos cargados. Sumalos en «Gastos recurrentes» para descontarlos acá.
      </p>
    );
  const toggle = (id: string, on: boolean) =>
    onChange(on ? skipped.filter((s) => s !== id) : [...skipped, id]);
  return (
    <div className="grid gap-1">
      <span className="text-sm">Gastos fijos que querés contar</span>
      <div className="grid max-h-56 gap-0.5 overflow-auto rounded-lg border p-1">
        {items.map((r) => (
          <label
            key={r.id}
            className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-1.5 text-sm hover:bg-muted/50"
          >
            <Checkbox
              checked={!skipped.includes(r.id)}
              onCheckedChange={(v) => toggle(r.id, v === true)}
            />
            <span className="min-w-0 flex-1 truncate">{r.name}</span>
            <span className="tabular-nums text-muted-foreground">
              {formatMoney(r.amount, r.currency)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

/** Ingresos extra: aguinaldo, bono o salario de un mes puntual. */
function ExtrasEditor({
  extras,
  onChange,
  startMonth,
  months,
  salary,
}: {
  extras: Extra[];
  onChange: (extras: Extra[]) => void;
  startMonth?: string;
  months: number;
  salary?: string;
}) {
  const options = useMemo(() => {
    if (!startMonth) return [];
    const [y, m] = startMonth.split('-').map(Number) as [number, number];
    return Array.from({ length: months }, (_, i) =>
      new Date(Date.UTC(y, m - 1 + i, 1)).toISOString().slice(0, 7),
    );
  }, [startMonth, months]);
  const update = (id: string, changes: Partial<Extra>) =>
    onChange(extras.map((e) => (e.id === id ? { ...e, ...changes } : e)));
  const suggest = () => {
    const half = (Number(salary ?? 0) / 2).toFixed(2);
    const missing = options
      .filter((m) => m.endsWith('-06') || m.endsWith('-12'))
      .filter((m) => !extras.some((e) => e.month === m && e.label === 'Aguinaldo'));
    onChange([
      ...extras,
      ...missing.map((month) => ({
        id: crypto.randomUUID(),
        month,
        amount: half,
        label: 'Aguinaldo' as const,
      })),
    ]);
  };

  return (
    <div className="grid gap-2">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm">Ingresos extra</span>
        <div className="flex gap-1">
          {Number(salary) > 0 && (
            <Button variant="ghost" size="sm" onClick={suggest}>
              Sugerir aguinaldo
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            disabled={options.length === 0}
            onClick={() =>
              onChange([
                ...extras,
                { id: crypto.randomUUID(), month: options[0]!, amount: '', label: 'Bono' },
              ])
            }
          >
            <Plus /> Agregar
          </Button>
        </div>
      </div>
      {extras.length === 0 && (
        <p className="text-xs text-muted-foreground">
          Aguinaldo, bono o salario extra de un mes puntual.
        </p>
      )}
      {extras.map((e) => (
        <div key={e.id} className="grid gap-2 rounded-lg border p-3">
          <div className="grid grid-cols-2 gap-2">
            <SelectField
              label="Tipo"
              value={e.label}
              onChange={(v) => v && update(e.id, { label: v as Extra['label'] })}
              options={CASH_EXTRA_LABELS.map((l) => ({ value: l, label: l }))}
            />
            <SelectField
              label="Mes"
              value={e.month}
              onChange={(v) => v && update(e.id, { month: v })}
              options={[...new Set([...options, e.month])].map((m) => ({
                value: m,
                label: monthShort(m),
                disabled: !options.includes(m),
              }))}
            />
          </div>
          <div className="grid grid-cols-[1fr_auto] items-end gap-2">
            <FormField
              label="Monto"
              inputMode="decimal"
              value={e.amount}
              error={
                e.amount && !amountSchema.safeParse(normalizeAmount(e.amount)).success
                  ? 'Ingresá un monto válido'
                  : undefined
              }
              onChange={(ev) => update(e.id, { amount: ev.target.value })}
            />
            <Button
              variant="ghost"
              size="icon"
              aria-label="Quitar"
              onClick={() => onChange(extras.filter((x) => x.id !== e.id))}
            >
              <Trash2 />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );
}

const config = {
  balance: { label: 'Plata disponible', color: 'var(--chart-1)' },
} satisfies ChartConfig;

function Results({ data }: { data: CashProjection }) {
  const { currency } = data;
  const [open, setOpen] = useState<string | null>(null);
  const start = Number(data.startBalance);
  const end = Number(data.days[data.days.length - 1]!.balance);
  const lastMonth = data.months[data.months.length - 1]!.month;
  const perMonth = (end - start) / data.months.length;
  const goesNegative = Number(data.lowest.balance) < 0;
  const byDay = new Map<string, { label: string; amount: number }[]>();
  for (const e of data.events) {
    byDay.set(e.date, [...(byDay.get(e.date) ?? []), { label: e.label, amount: Number(e.amount) }]);
  }
  const series = data.days.map((d) => {
    const events = byDay.get(d.date) ?? [];
    return {
      date: d.date,
      balance: Number(d.balance),
      events,
      net: events.reduce((sum, e) => sum + e.amount, 0),
    };
  });
  const warnings = [
    data.salary.count === 0 &&
      Number(data.salary.used) === 0 &&
      'No hay sueldos de este año con categoría «Salario»: escribí uno a la izquierda o categorizá tus cobros.',
    data.skipped.cardsWithoutDates > 0 &&
      'Hay tarjetas sin día de cierre o vencimiento: no se descuenta su resumen.',
    data.skipped.noRate > 0 &&
      'Sin cotización del dólar: lo que está en la otra moneda no se cuenta.',
  ].filter(Boolean);
  const monthOpen = data.months.find((m) => m.month === open);

  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Kpi label="Tenés hoy" hint="El saldo de tus cuentas hoy, sin contar los plazos fijos.">
          <Money amount={start} currency={currency} />
        </Kpi>
        <Kpi
          label={`Tendrías a fin de ${monthLabel(lastMonth)}`}
          hint="Tu saldo hoy más lo que cobrás y menos lo que pagás hasta fin del último mes."
          tone="primary"
        >
          <Money amount={end} currency={currency} />
        </Kpi>
        <Kpi
          label="Te queda por mes"
          hint="Lo que en promedio ganás o perdés cada mes: lo que entra menos lo que sale."
          tone={perMonth >= 0 ? 'positive' : 'negative'}
        >
          <Money amount={perMonth} currency={currency} signed />
        </Kpi>
      </div>
      {data.firstNegative ? (
        <p className="rounded-lg border border-negative/40 bg-negative/10 px-4 py-3 text-sm text-negative">
          Ojo: el {dayLabel(data.firstNegative)} te quedás sin plata disponible.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          El día que menos plata tenés es el {dayLabel(data.lowest.date)}:{' '}
          {formatMoney(data.lowest.balance, currency)}.
        </p>
      )}
      {warnings.map((w) => (
        <p key={String(w)} className="text-sm text-warning">
          {w}
        </p>
      ))}

      <Card>
        <CardHeader>
          <CardTitle>Cuánta plata vas a tener</CardTitle>
          <CardAction className="text-xs text-muted-foreground">
            Cada punto es un día en que entra o sale plata
          </CardAction>
        </CardHeader>
        <CardContent>
          <ChartContainer config={config} className="aspect-auto h-[260px] w-full">
            <AreaChart data={series} margin={{ left: 4, right: 4, top: 8 }}>
              <defs>
                <linearGradient id="fill-cash" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-balance)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--color-balance)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={40}
                tickFormatter={(d: string) => monthShort(d.slice(0, 7))}
              />
              <YAxis
                tickLine={false}
                axisLine={false}
                width={56}
                tickCount={4}
                tickFormatter={axisMoney}
              />
              {goesNegative && (
                <ReferenceLine y={0} stroke="var(--negative)" strokeDasharray="3 3" />
              )}
              <ChartTooltip
                cursor={{ strokeDasharray: '3 3' }}
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, payload) => {
                      const date = payload?.[0]?.payload?.date as string | undefined;
                      return date ? dayLabel(date) : '';
                    }}
                    formatter={(value, _name, item) => {
                      const events = (item.payload?.events ?? []) as {
                        label: string;
                        amount: number;
                      }[];
                      return (
                        <div className="flex w-full flex-col gap-1">
                          {events.map((e, i) => (
                            <span key={i} className="flex justify-between gap-4">
                              <span className="text-muted-foreground">{e.label}</span>
                              <span
                                className={cn(
                                  'font-medium tabular-nums',
                                  e.amount >= 0 ? 'text-positive' : 'text-negative',
                                )}
                              >
                                {e.amount >= 0 ? '+' : '−'}
                                {formatMoney(String(Math.abs(e.amount)), currency)}
                              </span>
                            </span>
                          ))}
                          <span
                            className={cn(
                              'flex justify-between gap-4',
                              events.length > 0 && 'border-t border-border/60 pt-1',
                            )}
                          >
                            <span className="text-muted-foreground">Disponible</span>
                            <span className="font-medium tabular-nums">
                              {formatMoney(String(value), currency)}
                            </span>
                          </span>
                        </div>
                      );
                    }}
                  />
                }
              />
              <Area
                dataKey="balance"
                type="stepAfter"
                stroke="var(--color-balance)"
                strokeWidth={2}
                fill="url(#fill-cash)"
                dot={(p: {
                  cx?: number;
                  cy?: number;
                  index?: number;
                  payload?: { net: number; events: unknown[] };
                }) =>
                  p.payload && p.payload.events.length > 0 ? (
                    <circle
                      key={p.index}
                      cx={p.cx}
                      cy={p.cy}
                      r={3.5}
                      fill={p.payload.net >= 0 ? 'var(--positive)' : 'var(--negative)'}
                      stroke="var(--card)"
                      strokeWidth={1.5}
                    />
                  ) : (
                    <g key={p.index} />
                  )
                }
                activeDot={{ r: 5 }}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
          <p className="mt-3 text-xs text-muted-foreground">
            Arranca con lo que tenés hoy en tus cuentas. Sube (punto verde) el día que cobrás y baja
            (punto rosa) cuando vencen tus gastos fijos y la tarjeta; los otros gastos bajan el
            último día de cada mes. Pasá el mouse por un punto para ver el detalle.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Mes a mes</CardTitle>
          <CardAction className="text-xs text-muted-foreground">
            Tocá un mes para ver el detalle
          </CardAction>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Mes</TableHead>
                <TableHead className="text-right">Entra</TableHead>
                <TableHead className="text-right">Sale</TableHead>
                <TableHead className="text-right">Te queda en el mes</TableHead>
                <TableHead className="text-right">Tendrías al cierre</TableHead>
                <TableHead className="w-8" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.months.map((m) => {
                const entra = Number(m.salary) + Number(m.extras);
                const sale = Number(m.fixed) + Number(m.other) + Number(m.cards);
                return (
                  <TableRow
                    key={m.month}
                    tabIndex={0}
                    role="button"
                    className="cursor-pointer"
                    onClick={() => setOpen(m.month)}
                    onKeyDown={(e) => e.key === 'Enter' && setOpen(m.month)}
                  >
                    <TableCell className="first-letter:uppercase">{monthLabel(m.month)}</TableCell>
                    <TableCell className="text-right tabular-nums text-positive">
                      {entra ? formatMoney(String(entra), currency) : '—'}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-negative">
                      {sale ? formatMoney(String(sale), currency) : '—'}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right tabular-nums',
                        entra - sale < 0 ? 'text-negative' : 'text-positive',
                      )}
                    >
                      {formatMoney(String(entra - sale), currency)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-medium tabular-nums',
                        Number(m.balance) < 0 && 'text-negative',
                      )}
                    >
                      {formatMoney(m.balance, currency)}
                    </TableCell>
                    <TableCell>
                      <ChevronRight className="size-4 text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <MonthDetail
        month={monthOpen}
        events={data.events}
        currency={currency}
        onClose={() => setOpen(null)}
      />
    </>
  );
}

const GROUPS: { kinds: CashEventKind[]; title: string }[] = [
  { kinds: ['salary'], title: 'Sueldo' },
  { kinds: ['extra'], title: 'Ingresos extra' },
  { kinds: ['recurring'], title: 'Gastos fijos' },
  { kinds: ['card'], title: 'Resumen de tarjeta' },
  { kinds: ['other'], title: 'Otros gastos' },
];

/** El desglose de un mes: cada concepto con sus montos y cuándo cae. */
function MonthDetail({
  month,
  events,
  currency,
  onClose,
}: {
  month?: CashProjectionMonth;
  events: CashEvent[];
  currency: Currency;
  onClose: () => void;
}) {
  const inMonth = month ? events.filter((e) => e.date.slice(0, 7) === month.month) : [];
  return (
    <Dialog open={!!month} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="first-letter:uppercase">
            {month && monthLabel(month.month)}
          </DialogTitle>
          <DialogDescription>
            Lo que entra y sale este mes y con cuánta plata cerrás.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          {GROUPS.map((g) => {
            const rows = inMonth.filter((e) => g.kinds.includes(e.kind));
            if (rows.length === 0) return null;
            const total = rows.reduce((s, e) => s + Number(e.amount), 0);
            return (
              <div key={g.title} className="grid gap-1">
                <div className="flex justify-between text-sm font-medium">
                  <span>{g.title}</span>
                  <span
                    className={cn('tabular-nums', total > 0 ? 'text-positive' : 'text-negative')}
                  >
                    {formatMoney(String(total), currency)}
                  </span>
                </div>
                {rows.map((e, i) => (
                  <div
                    key={`${e.date}-${i}`}
                    className="flex justify-between gap-3 text-xs text-muted-foreground"
                  >
                    <span className="truncate">
                      {e.label} · {dayLabel(e.date)}
                    </span>
                    <span className="tabular-nums">{formatMoney(e.amount, currency)}</span>
                  </div>
                ))}
              </div>
            );
          })}
          {inMonth.length === 0 && (
            <p className="text-sm text-muted-foreground">
              No hay movimientos proyectados este mes.
            </p>
          )}
          {month && (
            <div className="flex justify-between border-t pt-3 text-sm font-medium">
              <span>Tendrías al cierre</span>
              <span className="tabular-nums">{formatMoney(month.balance, currency)}</span>
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Kpi({
  label,
  hint,
  tone,
  children,
}: {
  label: string;
  hint: string;
  tone?: 'primary' | 'positive' | 'negative';
  children: ReactNode;
}) {
  return (
    <Card className="min-w-0 gap-2 py-4">
      <CardContent className="grid min-w-0 gap-1.5">
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="first-letter:uppercase">{label}</span>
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
            tone === 'positive' && 'text-positive',
            tone === 'negative' && 'text-negative',
          )}
        >
          {children}
        </div>
      </CardContent>
    </Card>
  );
}
