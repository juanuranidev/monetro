import type { Transaction } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatDay, formatMoney, toDateInput } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';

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
    <div className="grid gap-6">
      {[...days].map(([day, items]) => (
        <section key={day} aria-label={formatDay(day)}>
          <h3 className="mb-2 px-1 text-sm font-medium text-muted-foreground">{formatDay(day)}</h3>
          <Card className="gap-0 divide-y py-0">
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
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors first:rounded-t-xl last:rounded-b-xl hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:outline-none"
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
          </Card>
        </section>
      ))}
    </div>
  );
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
