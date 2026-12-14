import {
  DASHBOARD_CARDS,
  isDashboardCardEnabled,
  DASHBOARD_GROUPS,
  type DashboardCardKey,
  type DashboardGroup,
} from '@monetro/shared';
import { Check, Plus } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';
import { QueryClientProvider } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { DashboardCard } from './cards';
import { sampleContext, samplePreviewClient } from './preview-data';

/** Alto de una card en la grilla del dashboard (mismas medidas que `dashboard-grid`). */
const ROW = 44;
const GAP = 12;
const heightOf = (rows: number) => rows * ROW + (rows - 1) * GAP;
/** Ancho de referencia de la grilla de 12 columnas, para que la card se dibuje con sus proporciones. */
const GRID_WIDTH = 1200;

/** La card real con datos de ejemplo: mismo componente que el dashboard, sin pedir nada a la API. */
function Preview({ cardKey, bare }: { cardKey: DashboardCardKey; bare: boolean }) {
  const ctx = useMemo(() => sampleContext(), []);
  const client = useMemo(() => samplePreviewClient(ctx), [ctx]);
  const meta = DASHBOARD_CARDS[cardKey];
  return (
    <div className="min-w-0" data-bare={bare ? 'true' : undefined}>
      <div
        aria-hidden
        inert
        className="pointer-events-none mx-auto max-w-full select-none"
        style={{ width: (meta.w / 12) * GRID_WIDTH, height: heightOf(meta.h) }}
      >
        <QueryClientProvider client={client}>
          <DashboardCard key={cardKey} cardKey={cardKey} ctx={ctx} />
        </QueryClientProvider>
      </div>
    </div>
  );
}

export function AddCardDialog({
  open,
  onOpenChange,
  added,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  added: DashboardCardKey[];
  onAdd: (key: DashboardCardKey, bare: boolean) => void;
}) {
  const keys = (Object.keys(DASHBOARD_CARDS) as DashboardCardKey[]).filter(isDashboardCardEnabled);
  const [selected, setSelected] = useState<DashboardCardKey>(keys[0]!);
  // Con o sin la card gris alrededor; se aplica a la card que se agrega.
  const [bare, setBare] = useState(false);
  const meta = DASHBOARD_CARDS[selected];
  const done = added.includes(selected);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-dvh max-h-dvh w-full max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[90vh] sm:max-w-6xl sm:rounded-xl">
        <DialogHeader className="shrink-0 border-b p-4 pr-12 sm:p-6">
          <DialogTitle>Agregar cards</DialogTitle>
          <DialogDescription>
            Elegí un gráfico a la izquierda y mirá cómo queda a la derecha. Podés sumar varias
            seguidas; quedan en el borrador hasta que guardes el tablero. Las previews usan datos de
            ejemplo.
          </DialogDescription>
          <span className="text-xs text-muted-foreground tabular-nums">
            {added.length} de {keys.length} en el tablero
          </span>
        </DialogHeader>
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Catálogo agrupado: en celular ocupa la parte de arriba, con scroll propio. */}
          <nav
            aria-label="Gráficos disponibles"
            className="grid max-h-[40%] shrink-0 content-start gap-5 overflow-y-auto border-b p-4 sm:p-6 md:max-h-none md:w-80 md:border-r md:border-b-0 xl:w-96"
          >
            {(Object.keys(DASHBOARD_GROUPS) as DashboardGroup[]).map((group) => {
              const items = keys.filter((k) => DASHBOARD_CARDS[k].group === group);
              return (
                <section
                  key={group}
                  className="grid gap-2 border-t pt-5 first:border-t-0 first:pt-0"
                >
                  <h3 className="flex items-center justify-between gap-3 px-1">
                    <span className="text-sm font-semibold tracking-tight">
                      {DASHBOARD_GROUPS[group]}
                    </span>
                    <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
                      {items.length}
                    </span>
                  </h3>
                  {/* La línea vertical ata los items a su grupo. */}
                  <div className="ml-2.5 grid gap-0.5 border-l pl-2">
                    {items.map((key) => {
                      const isSelected = key === selected;
                      return (
                        <button
                          key={key}
                          type="button"
                          aria-pressed={isSelected}
                          onClick={() => setSelected(key)}
                          className={cn(
                            'flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors hover:bg-muted',
                            isSelected
                              ? 'bg-muted font-medium text-foreground'
                              : 'text-muted-foreground',
                          )}
                        >
                          <span className="truncate">{DASHBOARD_CARDS[key].title}</span>
                          {added.includes(key) && (
                            <Check
                              aria-label="En el tablero"
                              className="size-3.5 shrink-0 text-primary"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </nav>

          {/* Panel de configuración: la card elegida, grande, con su acción. */}
          <div className="grid min-h-0 min-w-0 flex-1 content-start gap-5 overflow-y-auto p-4 sm:p-6">
            <div className="grid gap-1">
              <span className="text-xs text-muted-foreground">{DASHBOARD_GROUPS[meta.group]}</span>
              <h3 className="text-lg font-semibold tracking-tight">{meta.title}</h3>
              <p className="text-sm text-muted-foreground">{meta.description}</p>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm font-medium">Estilo</span>
              <ToggleGroup
                type="single"
                variant="outline"
                size="lg"
                value={bare ? 'bare' : 'card'}
                onValueChange={(v) => v && setBare(v === 'bare')}
                aria-label="Estilo de la card"
              >
                <ToggleGroupItem value="card">Con fondo</ToggleGroupItem>
                <ToggleGroupItem value="bare">Sin fondo</ToggleGroupItem>
              </ToggleGroup>
            </div>
            <Preview cardKey={selected} bare={bare} />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
              <span className="text-xs text-muted-foreground tabular-nums">
                Ocupa {meta.w} de 12 columnas al agregarla
              </span>
              <Button disabled={done} onClick={() => onAdd(selected, bare)}>
                {done ? (
                  <>
                    <Check /> Ya está en el tablero
                  </>
                ) : (
                  <>
                    <Plus /> Agregar al tablero
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
