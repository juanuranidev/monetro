/*
 * Dashboard: grilla de cards reordenables. Pregunta de la pantalla: "¿cómo vengo con la plata y en qué se va?"
 * El modo edición trabaja sobre un borrador (Guardar / Cancelar); la disposición se guarda por usuario en la API.
 * Desvío consciente: los saldos por cuenta viven en la sidebar, no acá.
 */
import {
  CURRENCIES,
  type Currency,
  DASHBOARD_CARDS,
  type DashboardCardKey,
  type DashboardData,
  type DashboardLayout,
  DEFAULT_DASHBOARD_LAYOUT,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { CircleAlert, LayoutGrid, Pencil, Plus, RotateCcw, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import {
  accountsQuery,
  dashboardDataQuery,
  dashboardLayoutQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';
import { AddCardDialog } from './add-card-dialog';
import { DashboardGrid } from './dashboard-grid';
import {
  comparisonLabel,
  type DateRange,
  presetRange,
  RANGE_PRESETS,
  type RangePreset,
} from './range';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function DashboardPage() {
  const openDialog = useOpenDialog();
  const [preset, setPreset] = useState<RangePreset>('month');
  const [range, setRange] = useState<DateRange>(() => presetRange('month'));
  const [currencyChoice, setCurrency] = useState<Currency | null>(null);
  const [draft, setDraft] = useState<DashboardLayout | null>(null);
  const [adding, setAdding] = useState(false);

  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: saved } = useQuery(dashboardLayoutQuery);
  const currency =
    currencyChoice ?? CURRENCIES.find((c) => accounts.some((a) => a.currency === c)) ?? 'ARS';
  const { data } = useQuery(dashboardDataQuery({ currency, ...range }));
  const save = useApiMutation(
    (layout: DashboardLayout) => api('/users/me/dashboard', { method: 'PUT', body: layout }),
    [['dashboard-layout']],
    'Dashboard guardado',
  );

  if (!loadingAccounts && accounts.length === 0) {
    return (
      <>
        <PageTutorial tutorial="dashboard" />
        <PageHeader title="Resumen" />
        <EmptyState
          icon={<WalletCards />}
          title="Empezá creando una cuenta"
          description="Con una cuenta ya podés cargar gastos e ingresos y ver acá cómo venís."
          action={
            <Button onClick={() => openDialog({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          }
        />
      </>
    );
  }

  const editing = draft !== null;
  const layout = draft ?? saved;

  const pickPreset = (value: RangePreset) => {
    setPreset(value);
    if (value !== 'custom') setRange(presetRange(value));
  };
  const add = (key: DashboardCardKey) => {
    const { w, h } = DASHBOARD_CARDS[key];
    // y enorme: la grilla lo compacta al final.
    setDraft((d) => [...(d ?? []), { cardKey: key, x: 0, y: 9999, w, h }]);
  };

  return (
    <>
      <PageTutorial tutorial="dashboard" />
      <PageHeader
        title="Resumen"
        description="Lo que entra, lo que sale y cómo viene tu plata en el período."
        actions={
          <>
            {editing ? (
              <>
                <Button variant="outline" onClick={() => setAdding(true)}>
                  <Plus /> Agregar
                </Button>
                <Button variant="outline" onClick={() => setDraft(DEFAULT_DASHBOARD_LAYOUT)}>
                  <RotateCcw /> Restablecer
                </Button>
                <Button variant="ghost" onClick={() => setDraft(null)}>
                  Cancelar
                </Button>
                <Button
                  disabled={save.isPending}
                  onClick={() => save.mutate(draft, { onSuccess: () => setDraft(null) })}
                >
                  Guardar
                </Button>
              </>
            ) : (
              <Button
                variant="outline"
                onClick={() => setDraft(saved ?? DEFAULT_DASHBOARD_LAYOUT)}
                data-tutorial="dashboard-edit"
                disabled={!saved}
              >
                <Pencil /> Editar
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <ToggleGroup
          type="single"
          variant="outline"
          value={currency}
          onValueChange={(v) => v && setCurrency(v as Currency)}
          aria-label="Moneda"
          data-tutorial="dashboard-currency"
          className="rounded-full"
        >
          {CURRENCIES.map((c) => (
            <ToggleGroupItem key={c} value={c} className="px-3">
              {c}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <RateBadge data={data} currency={currency} />
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {preset === 'custom' && (
            <div className="flex items-center gap-1.5">
              <Input
                type="date"
                aria-label="Desde"
                value={range.from}
                max={range.to}
                onChange={(e) => e.target.value && setRange({ ...range, from: e.target.value })}
                className="w-36"
              />
              <Input
                type="date"
                aria-label="Hasta"
                value={range.to}
                min={range.from}
                onChange={(e) => e.target.value && setRange({ ...range, to: e.target.value })}
                className="w-36"
              />
            </div>
          )}
          <Select value={preset} onValueChange={(v) => pickPreset(v as RangePreset)}>
            <SelectTrigger
              data-tutorial="dashboard-period"
              aria-label="Período"
              className="w-44 rounded-full"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RANGE_PRESETS.map((p) => (
                <SelectItem key={p.value} value={p.value}>
                  {p.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!layout ? (
        <Skeleton className="h-96" />
      ) : layout.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid />}
          title="Tu dashboard está vacío"
          description="Agregá las cards que quieras ver."
          action={
            <Button onClick={() => (editing ? setAdding(true) : setDraft([]))}>
              <Plus /> Agregar cards
            </Button>
          }
        />
      ) : (
        <div data-tutorial="dashboard-cards">
          <DashboardGrid
            layout={layout}
            editing={editing}
            onChange={setDraft}
            ctx={{ data, currency, vs: comparisonLabel(range), ...range }}
          />
        </div>
      )}

      <AddCardDialog
        open={adding}
        onOpenChange={setAdding}
        added={(layout ?? []).map((c) => c.cardKey)}
        onAdd={add}
      />
    </>
  );
}

/** Cotización usada para convertir; si falta, avisa que lo de la otra moneda no suma. */
function RateBadge({ data, currency }: { data: DashboardData | undefined; currency: Currency }) {
  if (!data) return null;
  const other = currency === 'ARS' ? 'USD' : 'ARS';
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          className={cn(
            'inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs',
            data.rate ? 'text-muted-foreground tabular-nums' : 'border-warning/40 text-warning',
          )}
        >
          {data.rate ? (
            `US$ 1 = ${formatMoney(data.rate.sell, 'ARS')}`
          ) : (
            <>
              <CircleAlert className="size-3.5" /> Sin cotización
            </>
          )}
        </span>
      </TooltipTrigger>
      <TooltipContent>
        {data.rate
          ? `Dólar Nación (venta, Ámbito). Todo lo que está en ${other} se convierte a ${currency} con esta cotización.`
          : `No se pudo obtener el dólar. Solo se cuentan los movimientos en ${currency}.`}
      </TooltipContent>
    </Tooltip>
  );
}
