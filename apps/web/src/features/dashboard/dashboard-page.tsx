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
  type DashboardLayout,
  DEFAULT_DASHBOARD_LAYOUT,
  LABELS,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, Pencil, Plus, RotateCcw, WalletCards } from '@/components/icons';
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
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import {
  accountsQuery,
  dashboardDataQuery,
  dashboardLayoutQuery,
  useApiMutation,
} from '@/lib/queries';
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
  const [draft, setDraft] = useState<DashboardLayout | null>(null);
  const [adding, setAdding] = useState(false);

  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: saved } = useQuery(dashboardLayoutQuery);
  // Una sección por moneda en la que el usuario tiene cuentas: cada valor en su moneda, sin convertir.
  const present = CURRENCIES.filter((c) => accounts.some((a) => a.currency === c));
  const currencies: Currency[] = present.length > 0 ? present : ['ARS'];
  const save = useApiMutation(
    (layout: DashboardLayout) => api('/users/me/dashboard', { method: 'PUT', body: layout }),
    [['dashboard-layout']],
    'Dashboard guardado',
  );

  if (!loadingAccounts && accounts.length === 0) {
    return (
      <>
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
  const add = (key: DashboardCardKey, bare: boolean) => {
    const { w, h } = DASHBOARD_CARDS[key];
    // y enorme: la grilla lo compacta al final.
    setDraft((d) => [...(d ?? []), { cardKey: key, x: 0, y: 9999, w, h, ...(bare && { bare }) }]);
  };

  return (
    <>
      {/* El tutorial espera a que haya cuentas: sobre la pantalla vacía no tiene nada que señalar. */}
      {!loadingAccounts && <PageTutorial tutorial="dashboard" />}
      {/* Título a la izquierda y filtro de período a la derecha. */}
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <div className="grid gap-1.5">
          <h1 className="text-title">Resumen</h1>
          <p className="text-sm text-muted-foreground">
            Lo que entra, lo que sale y cómo viene tu plata en el período.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {layout && !editing && layout.length > 0 && (
            <Button
              variant="outline"
              onClick={() => setDraft(saved ?? DEFAULT_DASHBOARD_LAYOUT)}
              data-tutorial="dashboard-edit"
              disabled={!saved}
            >
              <Pencil /> Editar dashboard
            </Button>
          )}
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
              className="h-9 w-44 rounded-lg"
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
        <div data-tutorial="dashboard-cards" className="grid grid-cols-[minmax(0,1fr)] gap-10">
          {/* En edición se arma la disposición una sola vez; al guardar se ve en cada moneda. */}
          {(editing ? currencies.slice(0, 1) : currencies).map((currency) => (
            <CurrencySection
              key={currency}
              currency={currency}
              titled={currencies.length > 1}
              layout={layout}
              editing={editing}
              onChange={setDraft}
              range={range}
            />
          ))}
        </div>
      )}

      {/* Editar: barra flotante, igual que la de selección de movimientos. Siempre a la vista, sin
          tener que ir al final de la página para guardar. El espacio de abajo evita que tape cards. */}
      {editing && (
        <>
          <div aria-hidden className="h-20" />
          <div
            role="toolbar"
            aria-label="Edición del dashboard"
            className="fixed bottom-6 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-2xl border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg"
          >
            <span>Editando el dashboard</span>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setAdding(true)}>
                <Plus /> Agregar card
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setDraft(DEFAULT_DASHBOARD_LAYOUT)}
              >
                <RotateCcw /> Restablecer
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setDraft(null)}>
                Cancelar
              </Button>
              <Button
                size="sm"
                disabled={save.isPending}
                onClick={() => save.mutate(draft, { onSuccess: () => setDraft(null) })}
              >
                Guardar cambios
              </Button>
            </div>
          </div>
        </>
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

/** El dashboard de una moneda: sus datos sin convertir y la misma disposición de cards. */
function CurrencySection({
  currency,
  titled,
  layout,
  editing,
  onChange,
  range,
}: {
  currency: Currency;
  titled: boolean;
  layout: DashboardLayout;
  editing: boolean;
  onChange: (layout: DashboardLayout) => void;
  range: DateRange;
}) {
  const { data } = useQuery(dashboardDataQuery({ currency, convert: 'false', ...range }));
  return (
    <section className="grid min-w-0 gap-3">
      {titled && (
        <h2 className="text-sm font-medium text-muted-foreground">
          {LABELS.currency[currency]} · {currency}
        </h2>
      )}
      <DashboardGrid
        layout={layout}
        editing={editing}
        onChange={onChange}
        ctx={{ data, currency, vs: comparisonLabel(range), ...range }}
      />
    </section>
  );
}
