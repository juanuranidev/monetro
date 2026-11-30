import {
  DASHBOARD_CARDS,
  DASHBOARD_GROUPS,
  type DashboardCardKey,
  type DashboardGroup,
} from '@monetro/shared';
import { Check, Plus } from 'lucide-react';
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
  'kpis' | 'bars' | 'area' | 'list' | 'rank' | 'heat' | 'progress' | 'donut' | 'table';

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
  income_only: 'area',
  expense_only: 'area',
  expense_donut: 'donut',
  income_donut: 'donut',
  category_evolution: 'bars',
  net_by_month: 'bars',
  income_vs_expense_by_month: 'bars',
  monthly_table: 'table',
  capital_evolution: 'area',
  fixed_deposits_total: 'kpis',
  fixed_deposits_upcoming: 'list',
  fixed_deposits_by_bank: 'rank',
};

const HEIGHTS = [38, 62, 28, 74, 50, 86, 44, 66, 34, 58];
const HEAT = ['bg-muted', 'bg-negative/20', 'bg-negative/45', 'bg-negative/80'];

/** Dibujo esquemático de la card: da la idea de qué muestra sin pedir datos. */
function Preview({ cardKey }: { cardKey: DashboardCardKey }) {
  const kind = KIND[cardKey];
  const barColor =
    cardKey === 'income_pro'
      ? 'bg-primary/60'
      : cardKey === 'expense_pro'
        ? 'bg-negative/60'
        : null;
  return (
    <div aria-hidden className="h-20 overflow-hidden rounded-md bg-muted/50 p-2.5">
      {kind === 'kpis' && (
        <div className="grid h-full grid-rows-[auto_1fr] gap-2">
          <div className="flex gap-2">
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={cn('h-3 flex-1 rounded-sm', i === 0 ? 'bg-primary/40' : 'bg-border')}
              />
            ))}
          </div>
          <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="size-full">
            <path
              d="M0 26 L20 20 L40 22 L60 12 L80 14 L100 4"
              fill="none"
              className="stroke-primary"
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d="M0 28 L25 24 L50 20 L75 18 L100 14"
              fill="none"
              className="stroke-muted-foreground/50"
              strokeDasharray="3 3"
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>
      )}
      {kind === 'bars' && (
        <div className="flex h-full items-end gap-1.5">
          {HEIGHTS.map((h, i) => (
            <span
              key={i}
              style={{ height: `${h}%` }}
              className={cn(
                'flex-1 rounded-t-sm',
                barColor ?? (i % 2 ? 'bg-negative/60' : 'bg-primary/60'),
              )}
            />
          ))}
        </div>
      )}
      {kind === 'area' && (
        <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="size-full">
          <path
            d="M0 24 L20 20 L40 22 L60 14 L80 10 L100 6 L100 30 L0 30 Z"
            className="fill-primary/15"
          />
          <path
            d="M0 24 L20 20 L40 22 L60 14 L80 10 L100 6"
            fill="none"
            className="stroke-primary"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {kind === 'list' && (
        <div className="grid h-full content-between">
          {[0, 1, 2].map((i) => (
            <div key={i} className="flex items-center gap-2">
              <span className="size-3 rounded-full bg-border" />
              <span className="h-2 flex-1 rounded-sm bg-border" />
              <span
                className={cn(
                  'h-2 w-8 rounded-sm',
                  cardKey === 'pending_review' ? 'bg-warning/50' : 'bg-muted-foreground/30',
                )}
              />
            </div>
          ))}
        </div>
      )}
      {kind === 'rank' && (
        <div className="grid h-full content-between">
          {[90, 62, 40, 24].map((w) => (
            <span key={w} className="h-1 rounded-full bg-border">
              <span
                className="block h-full rounded-full bg-primary/70"
                style={{ width: `${w}%` }}
              />
            </span>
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
        <div className="grid h-full place-items-center">
          <span
            className={cn(
              'size-16 rounded-full border-[12px]',
              cardKey === 'income_donut' ? 'border-primary/60' : 'border-negative/60',
            )}
            style={{ borderRightColor: 'transparent', borderBottomColor: 'transparent' }}
          />
        </div>
      )}
      {kind === 'table' && (
        <div className="grid h-full content-between">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={cn('h-1.5 rounded-sm', i === 3 ? 'bg-border' : 'bg-border/70')}
            />
          ))}
        </div>
      )}
      {kind === 'progress' && (
        <div className="grid h-full content-around gap-1">
          {[78, 32].map((w) => (
            <span key={w} className="h-2 rounded-full bg-border">
              <span
                className="block h-full rounded-full bg-primary/70"
                style={{ width: `${w}%` }}
              />
            </span>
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
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Agregar card</DialogTitle>
          <DialogDescription>Se suma al borrador; guardás desde el tablero.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-6">
          {(Object.keys(DASHBOARD_GROUPS) as DashboardGroup[]).map((group) => (
            <section key={group} className="grid gap-3">
              <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
                {DASHBOARD_GROUPS[group]}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                {keys
                  .filter((k) => DASHBOARD_CARDS[k].group === group)
                  .map((key) => {
                    const done = added.includes(key);
                    const meta = DASHBOARD_CARDS[key];
                    return (
                      <div key={key} className="grid gap-3 rounded-xl border p-3">
                        <Preview cardKey={key} />
                        <div className="flex items-start justify-between gap-3">
                          <div className="grid gap-0.5">
                            <span className="font-medium">{meta.title}</span>
                            <span className="text-xs text-muted-foreground">
                              {meta.description}
                            </span>
                          </div>
                          <Button
                            size="sm"
                            variant={done ? 'ghost' : 'outline'}
                            disabled={done}
                            onClick={() => onAdd(key)}
                            aria-label={done ? `${meta.title} ya está` : `Agregar ${meta.title}`}
                          >
                            {done ? <Check /> : <Plus />}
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
