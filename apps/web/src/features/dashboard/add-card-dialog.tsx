import {
  DASHBOARD_CARDS,
  DASHBOARD_GROUPS,
  type DashboardCardKey,
  type DashboardGroup,
} from '@monetro/shared';
import { Check, Plus } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

type PreviewKind =
  | 'kpis'
  | 'kpi'
  | 'number'
  | 'bars'
  | 'signed'
  | 'area'
  | 'list'
  | 'rank'
  | 'heat'
  | 'progress'
  | 'donut'
  | 'table';

const KIND: Record<DashboardCardKey, PreviewKind> = {
  summary: 'kpis',
  income_pro: 'bars',
  expense_pro: 'bars',
  cash_flow: 'bars',
  balance_history: 'area',
  recent_transactions: 'list',
  pending_review: 'list',
  by_category: 'rank',
  activity_heatmap: 'heat',
  cards_vs_limit: 'progress',
  income_only: 'kpi',
  expense_only: 'kpi',
  income_total: 'number',
  expense_total: 'number',
  expense_donut: 'donut',
  income_donut: 'donut',
  category_evolution: 'bars',
  net_by_month: 'signed',
  income_vs_expense_by_month: 'bars',
  monthly_table: 'table',
  capital_evolution: 'area',
  capital_monthly: 'area',
  fixed_deposits_total: 'kpi',
  fixed_deposits_upcoming: 'list',
  fixed_deposits_by_bank: 'rank',
};

/* Datos de ejemplo fijos: no salen de la API, así que la preview es igual para todos. */
const BARS = [38, 62, 28, 74, 50, 86, 44, 66, 34, 58, 70, 46];
const SIGNED = [30, -18, 42, -10, 56, -24, 22, 48, -12, 38, 26, -8];
const AREA_LINE = 'M0 30 L17 26 L34 28 L51 19 L68 16 L84 10 L100 6';
const AREA_FILL = `${AREA_LINE} L100 40 L0 40 Z`;
const HEAT = ['bg-muted', 'bg-negative/20', 'bg-negative/45', 'bg-negative/80'];
const BAR_TONE = ['bg-primary/60', 'bg-negative/60'];

/** Etiqueta de ejemplo para ejes y filas, en tipografía chica. */
const Tag = ({ children, className }: { children: string; className?: string }) => (
  <span className={cn('text-[10px] leading-none text-muted-foreground tabular-nums', className)}>
    {children}
  </span>
);

/** Vista previa con datos de ejemplo: muestra la forma real de cada card, sin pedir datos. */
function Preview({ cardKey }: { cardKey: DashboardCardKey }) {
  const kind = KIND[cardKey];
  const tone =
    cardKey === 'income_pro' || cardKey === 'income_only'
      ? 'primary'
      : cardKey === 'expense_pro' || cardKey === 'expense_only'
        ? 'negative'
        : null;
  return (
    <div
      aria-hidden
      className="flex h-40 flex-col justify-between overflow-hidden rounded-lg border bg-muted/40 p-3"
    >
      {kind === 'kpis' && (
        <div className="grid h-full grid-rows-[auto_1fr] gap-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              ['Ingresos', '$ 1,8 M', 'text-primary'],
              ['Gastos', '$ 1,2 M', 'text-negative'],
              ['Neto', '$ 0,6 M', 'text-foreground'],
            ].map(([label, value, color]) => (
              <div key={label} className="grid gap-0.5">
                <Tag>{label}</Tag>
                <span className={cn('text-sm font-semibold tabular-nums', color)}>{value}</span>
              </div>
            ))}
          </div>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="size-full">
            <path
              d={AREA_LINE}
              fill="none"
              className="stroke-primary"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M0 34 L17 31 L34 33 L51 27 L68 25 L84 22 L100 20"
              fill="none"
              className="stroke-muted-foreground/50"
              strokeDasharray="3 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      )}
      {kind === 'kpi' && (
        <>
          <div className="grid gap-0.5">
            <Tag>{cardKey === 'fixed_deposits_total' ? 'Valor de hoy' : 'Total del período'}</Tag>
            <span
              className={cn(
                'text-lg font-semibold tabular-nums',
                tone === 'primary' && 'text-primary',
                tone === 'negative' && 'text-negative',
              )}
            >
              {cardKey === 'fixed_deposits_total'
                ? '$ 4,2 M'
                : tone === 'negative'
                  ? '$ 1,2 M'
                  : '$ 1,8 M'}
            </span>
            <Tag className="text-[10px]">
              {cardKey === 'fixed_deposits_total'
                ? '+ $ 186 k de interés'
                : '▲ 12% vs. período anterior'}
            </Tag>
          </div>
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-14 w-full">
            <path
              d={AREA_FILL}
              className={tone === 'negative' ? 'fill-negative/15' : 'fill-primary/15'}
            />
            <path
              d={AREA_LINE}
              fill="none"
              className={tone === 'negative' ? 'stroke-negative' : 'stroke-primary'}
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </>
      )}
      {kind === 'number' && (
        <div className="grid content-center gap-1">
          <Tag>{cardKey === 'expense_total' ? 'Total de gastos' : 'Total de ingresos'}</Tag>
          <span
            className={cn(
              'text-2xl font-semibold tabular-nums',
              cardKey === 'expense_total' ? 'text-negative' : 'text-primary',
            )}
          >
            {cardKey === 'expense_total' ? '$ 1,2 M' : '$ 1,8 M'}
          </span>
          <Tag>▲ 12% vs. período anterior</Tag>
        </div>
      )}
      {kind === 'bars' && (
        <>
          <div className="flex h-full items-end gap-1.5">
            {BARS.map((h, i) => (
              <span
                key={i}
                style={{ height: `${h}%` }}
                className={cn(
                  'flex-1 rounded-t-sm',
                  tone === 'primary' && 'bg-primary/60',
                  tone === 'negative' && 'bg-negative/60',
                  !tone && (BAR_TONE[i % 2] ?? 'bg-primary/60'),
                )}
              />
            ))}
          </div>
        </>
      )}
      {kind === 'signed' && (
        <div className="relative flex h-full items-center">
          <span className="absolute inset-x-0 top-1/2 h-px bg-border" />
          <div className="flex h-full w-full items-center gap-1.5">
            {SIGNED.map((v, i) => (
              <span key={i} className="relative flex h-full flex-1 flex-col justify-center">
                <span
                  style={{ height: `${Math.abs(v)}%` }}
                  className={cn(
                    'absolute left-0 right-0 rounded-sm',
                    v >= 0 ? 'bottom-1/2 bg-primary/60' : 'top-1/2 bg-negative/60',
                  )}
                />
              </span>
            ))}
          </div>
        </div>
      )}
      {kind === 'area' && (
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="size-full">
          <path d={AREA_FILL} className="fill-primary/15" />
          <path
            d={AREA_LINE}
            fill="none"
            className="stroke-primary"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {kind === 'list' && (
        <div className="grid h-full content-between">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <span
                className={cn(
                  'size-2.5 shrink-0 rounded-full',
                  cardKey === 'pending_review' ? 'bg-warning/70' : 'bg-border',
                )}
              />
              <span className="h-2 flex-1 rounded-sm bg-border" />
              <span className="h-2 w-10 rounded-sm bg-muted-foreground/30" />
            </div>
          ))}
        </div>
      )}
      {kind === 'rank' && (
        <div className="grid h-full content-between">
          {[90, 66, 44, 26].map((w, i) => (
            <div key={w} className="flex items-center gap-2">
              <span className="h-2 w-12 shrink-0 rounded-sm bg-border" />
              <span className="h-2 flex-1 rounded-full bg-border">
                <span
                  className={cn(
                    'block h-full rounded-full',
                    i === 0 && cardKey === 'fixed_deposits_by_bank'
                      ? 'bg-primary'
                      : 'bg-primary/70',
                  )}
                  style={{ width: `${w}%` }}
                />
              </span>
            </div>
          ))}
        </div>
      )}
      {kind === 'heat' && (
        <div className="grid h-full grid-flow-col grid-rows-5 gap-[3px]">
          {Array.from({ length: 50 }, (_, i) => (
            <span key={i} className={cn('rounded-[2px]', HEAT[(i * 7 + (i >> 2)) % 4])} />
          ))}
        </div>
      )}
      {kind === 'donut' && (
        <div className="flex h-full items-center gap-4">
          <svg viewBox="0 0 36 36" className="size-24 shrink-0 -rotate-90">
            <circle
              r="15.9"
              cx="18"
              cy="18"
              pathLength="100"
              fill="none"
              strokeWidth="5"
              className="stroke-primary"
              strokeDasharray="38 62"
            />
            <circle
              r="15.9"
              cx="18"
              cy="18"
              pathLength="100"
              fill="none"
              strokeWidth="5"
              className="stroke-primary/60"
              strokeDasharray="24 76"
              strokeDashoffset="-38"
            />
            <circle
              r="15.9"
              cx="18"
              cy="18"
              pathLength="100"
              fill="none"
              strokeWidth="5"
              className="stroke-negative/50"
              strokeDasharray="20 80"
              strokeDashoffset="-62"
            />
            <circle
              r="15.9"
              cx="18"
              cy="18"
              pathLength="100"
              fill="none"
              strokeWidth="5"
              className="stroke-muted-foreground/40"
              strokeDasharray="18 82"
              strokeDashoffset="-82"
            />
          </svg>
          <div className="grid flex-1 gap-2">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="h-2 rounded-sm bg-border"
                style={{ width: `${88 - i * 22}%` }}
              />
            ))}
          </div>
        </div>
      )}
      {kind === 'table' && (
        <div className="grid h-full content-between">
          <div className="grid grid-cols-4 gap-2 border-b pb-1.5">
            {['Mes', 'Ingresos', 'Gastos', 'Neto'].map((h) => (
              <Tag key={h}>{h}</Tag>
            ))}
          </div>
          {[0, 1, 2].map((i) => (
            <div key={i} className="grid grid-cols-4 gap-2">
              <span className="h-1.5 rounded-sm bg-border" />
              <span className="h-1.5 rounded-sm bg-primary/40" />
              <span className="h-1.5 rounded-sm bg-negative/40" />
              <span className="h-1.5 rounded-sm bg-border" />
            </div>
          ))}
        </div>
      )}
      {kind === 'progress' && (
        <div className="grid h-full content-around gap-3">
          {[
            [78, 'Visa'],
            [32, 'Mastercard'],
          ].map(([w, name]) => (
            <div key={name} className="grid gap-1">
              <Tag>{String(name)}</Tag>
              <span className="h-2 rounded-full bg-border">
                <span
                  className={cn(
                    'block h-full rounded-full',
                    Number(w) > 70 ? 'bg-negative/70' : 'bg-primary/70',
                  )}
                  style={{ width: `${w}%` }}
                />
              </span>
            </div>
          ))}
        </div>
      )}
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
  onAdd: (key: DashboardCardKey) => void;
}) {
  const keys = Object.keys(DASHBOARD_CARDS) as DashboardCardKey[];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-dvh max-h-dvh w-full max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 sm:h-[90vh] sm:max-w-6xl sm:rounded-xl">
        <DialogHeader className="shrink-0 border-b p-4 pr-12 sm:p-6">
          <DialogTitle>Agregar cards</DialogTitle>
          <DialogDescription>
            Podés sumar varias seguidas; quedan en el borrador hasta que guardes el tablero. Las
            previews usan datos de ejemplo.
          </DialogDescription>
          <span className="text-xs text-muted-foreground tabular-nums">
            {added.length} de {keys.length} en el tablero
          </span>
        </DialogHeader>
        <div className="grid min-h-0 flex-1 gap-8 overflow-y-auto p-4 sm:p-6">
          {(Object.keys(DASHBOARD_GROUPS) as DashboardGroup[]).map((group) => (
            <section key={group} className="grid gap-3">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {DASHBOARD_GROUPS[group]}
              </h3>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {keys
                  .filter((k) => DASHBOARD_CARDS[k].group === group)
                  .map((key) => {
                    const done = added.includes(key);
                    const meta = DASHBOARD_CARDS[key];
                    return (
                      <div
                        key={key}
                        className={cn(
                          'grid gap-3 rounded-xl border p-3 transition-colors',
                          done && 'border-primary/40 bg-primary/5',
                        )}
                      >
                        <Preview cardKey={key} />
                        <div className="flex items-start justify-between gap-3">
                          <div className="grid min-w-0 gap-1">
                            <span className="flex flex-wrap items-center gap-2 font-medium">
                              {meta.title}
                              {done && (
                                <Badge variant="secondary" className="text-primary">
                                  <Check className="size-3" /> En el tablero
                                </Badge>
                              )}
                            </span>
                            <span className="text-xs text-muted-foreground">
                              {meta.description}
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant={done ? 'ghost' : 'outline'}
                            disabled={done}
                            onClick={() => onAdd(key)}
                            className="shrink-0"
                          >
                            {done ? (
                              <>
                                <Check /> Agregada
                              </>
                            ) : (
                              <>
                                <Plus /> Agregar
                              </>
                            )}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
