import type { Transaction } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatDay, formatMoney, toDateInput } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { totalsByCurrency } from './summary';

/** Movimientos agrupados por día. Cada fila abre el formulario de edición. */
export function TransactionList({
  transactions,
  loading,
  empty,
  limit,
}: {
  transactions: Transaction[];
  loading?: boolean;
  empty?: React.ReactNode;
  limit?: number;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const openDialog = useOpenDialog();

  if (loading) return <ListSkeleton />;
  if (transactions.length === 0) return <>{empty}</>;

  const shown = limit ? transactions.slice(0, limit) : transactions;
  const days = new Map<string, Transaction[]>();
  for (const t of shown) {
    const day = toDateInput(t.occurredAt);
    days.set(day, [...(days.get(day) ?? []), t]);
  }

  return (
    <Card className="gap-0 overflow-hidden py-0">
      {[...days].map(([day, items]) => (
        <section key={day} aria-label={formatDay(day)} className="border-b last:border-b-0">
          <h3 className="flex items-center justify-between bg-muted/40 px-4 py-2 text-xs font-medium text-muted-foreground">
            <span>{formatDay(day)}</span>
            <span className="tabular-nums">{dayTotal(items)}</span>
          </h3>
          <div className="divide-y">
            {items.map((t) => {
              const category = categories.find((c) => c.id === t.categoryId);
              const account = accounts.find((a) => a.id === t.accountId);
              const card = cards.find((c) => c.id === t.creditCardId);
              const pending = t.status === 'pending_review';
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => openDialog({ kind: 'transaction', transaction: t })}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
                >
                  <span
                    aria-hidden
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-muted text-lg"
                  >
                    {category?.emoji ?? (t.type === 'income' ? '💰' : '🧾')}
                  </span>
                  <span className="grid min-w-0 flex-1 gap-0.5">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{t.description}</span>
                      {pending && (
                        <Badge variant="outline" className="border-warning/50 text-warning">
                          Pendiente
                        </Badge>
                      )}
                    </span>
                    <span className="truncate text-sm text-muted-foreground">
                      {[category?.name ?? 'Sin categoría', card?.name ?? account?.name]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'shrink-0 font-semibold tabular-nums',
                      t.type === 'income' ? 'text-positive' : 'text-foreground',
                      pending && 'opacity-60',
                    )}
                  >
                    {t.type === 'income' ? '+' : '−'}
                    {formatMoney(t.amount, t.currency)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </Card>
  );
}

/** Neto del día por moneda ("−$ 12.000 · −US$ 10"), solo de lo confirmado. */
function dayTotal(items: Transaction[]) {
  return totalsByCurrency(items)
    .map(
      (t) =>
        `${t.net > 0 ? '+' : t.net < 0 ? '−' : ''}${formatMoney(String(Math.abs(t.net)), t.currency)}`,
    )
    .join(' · ');
}

function ListSkeleton() {
  return (
    <Card className="gap-0 divide-y py-0" aria-busy="true" aria-label="Cargando movimientos">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="grid flex-1 gap-2">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="h-3 w-24" />
          </div>
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </Card>
  );
}
