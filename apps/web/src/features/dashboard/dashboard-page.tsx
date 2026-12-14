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
  isDashboardCardEnabled,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Check,
  Filter,
  LayoutGrid,
  Pencil,
  Plus,
  RotateCcw,
  WalletCards,
} from '@/components/icons';
import { useState } from 'react';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import {
  accountsQuery,
  dashboardDataQuery,
  dashboardLayoutQuery,
  useApiMutation,
} from '@/lib/queries';
import { AddCardDialog } from './add-card-dialog';
import { DashboardFilters } from './dashboard-filters';
import { DashboardGrid } from './dashboard-grid';
import {
  comparisonLabel,
  type DateRange,
  presetRange,
  rangeLabel,
  type RangePreset,
} from './range';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

const VIEW_KEY = 'dashboard-currency';
interface ViewOption {
  value: string;
  label: string;
}

export function DashboardPage() {
  const [preset, setPreset] = useState<RangePreset>('month');
  const [range, setRange] = useState<DateRange>(() => presetRange('month'));
  const [draft, setDraft] = useState<DashboardLayout | null>(null);
  const [adding, setAdding] = useState(false);
  const [filtering, setFiltering] = useState(false);

  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: saved } = useQuery(dashboardLayoutQuery);
  // Monedas de las cuentas que cuentan en el dashboard (las excluidas no).
  const present = CURRENCIES.filter((c) =>
    accounts.some((a) => a.currency === c && !a.excludeFromStats),
  );
  const options: ViewOption[] = present.map((c) => ({ value: c, label: c }));
  const [stored, setStored] = useState(() => localStorage.getItem(VIEW_KEY));
  const view = options.find((o) => o.value === stored) ?? options[0];
  const currency = (view?.value ?? 'ARS') as Currency;
  const { data } = useQuery(dashboardDataQuery({ currency, convert: 'false', ...range }));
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
            <Button asChild>
              <Link to="/accounts">
                <Plus /> Ir a Cuentas
              </Link>
            </Button>
          }
        />
      </>
    );
  }

  const editing = draft !== null;
  // Las cards desactivadas se ocultan; siguen guardadas hasta que se reactiven.
  const layout = (draft ?? saved)?.filter((c) => isDashboardCardEnabled(c.cardKey));

  const pickCurrency = (value: string) => {
    localStorage.setItem(VIEW_KEY, value);
    setStored(value);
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
          <span className="mr-1 text-sm text-muted-foreground tabular-nums">
            {rangeLabel(range)}
            {options.length > 1 && ` · ${currency}`}
          </span>
          {/* Editar y filtros siempre a la vista; mientras se edita, el lápiz pasa a ser el tilde que guarda. */}
          {layout && (layout.length > 0 || editing) && (
            <Tooltip>
              <TooltipTrigger asChild>
                {editing ? (
                  <Button
                    size="icon"
                    aria-label="Guardar cambios"
                    disabled={save.isPending}
                    onClick={() => save.mutate(draft, { onSuccess: () => setDraft(null) })}
                  >
                    <Check />
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    size="icon"
                    aria-label="Editar dashboard"
                    onClick={() => setDraft(layout)}
                    data-tutorial="dashboard-edit"
                    disabled={!saved}
                  >
                    <Pencil />
                  </Button>
                )}
              </TooltipTrigger>
              <TooltipContent>{editing ? 'Guardar cambios' : 'Editar dashboard'}</TooltipContent>
            </Tooltip>
          )}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="outline"
                size="icon"
                aria-label="Filtros"
                data-tutorial="dashboard-period"
                onClick={() => setFiltering(true)}
              >
                <Filter />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Filtros</TooltipContent>
          </Tooltip>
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
          <DashboardGrid
            layout={layout}
            editing={editing}
            onChange={setDraft}
            ctx={{
              data,
              currency,

              vs: comparisonLabel(range),
              ...range,
            }}
          />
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

      <DashboardFilters
        open={filtering}
        onOpenChange={setFiltering}
        value={{ preset, range, currency }}
        currencies={options.map((o) => o.value)}
        onApply={(next) => {
          setPreset(next.preset);
          setRange(next.range);
          pickCurrency(next.currency);
        }}
      />

      <AddCardDialog
        open={adding}
        onOpenChange={setAdding}
        added={(layout ?? []).map((c) => c.cardKey)}
        onAdd={add}
      />
    </>
  );
}
