import type { TransactionListItem } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatDay, formatMoney, toDateInput } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { totalsByCurrency } from './summary';

type Row = TransactionListItem;

/**
 * Movimientos agrupados por día. Cada fila abre el formulario de edición. Con `balanceAfter`
 * (listado de una cuenta), cada día muestra el saldo de la cuenta después de su último movimiento.
 */
export function TransactionList({
  transactions,
  loading,
  empty,
}: {
  transactions: Row[];
  loading?: boolean;
  empty?: React.ReactNode;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const openDialog = useOpenDialog();

  if (loading) return <ListSkeleton />;
  if (transactions.length === 0) return <>{empty}</>;

  // La API devuelve los más nuevos primero: el primero de cada día es su último movimiento.
  const days = new Map<string, Row[]>();
  for (const t of transactions) {
    const day = toDateInput(t.occurredAt);
    days.set(day, [...(days.get(day) ?? []), t]);
  }

  return (
    <Card className="gap-0 overflow-hidden py-0">
      {[...days].map(([day, items]) => {
        const balance = items[0]?.balanceAfter;
        return (
          <section key={day} aria-label={formatDay(day)} className="border-b last:border-b-0">
            <h3 className="flex items-center justify-between gap-3 px-5 pt-4 pb-2 text-[13px] font-medium text-muted-foreground">
              <span>{formatDay(day)}</span>
              <span className="text-right tabular-nums">
                {dayTotal(items)}
                {balance != null && (
                  <span className="ml-2 text-foreground/80">
                    · Saldo <Money amount={balance} currency={items[0]!.currency} />
                  </span>
                )}
              </span>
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
                    className="flex w-full items-center gap-3 px-5 py-3 text-left transition-colors hover:bg-muted/40 focus-visible:bg-muted/40 focus-visible:outline-none"
                  >
                    <span
                      aria-hidden
                      className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-base"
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
                    <span className={cn('shrink-0 text-right', pending && 'opacity-60')}>
                      <span
                        className={cn(
                          'block font-semibold tabular-nums',
                          t.type === 'income' ? 'text-positive' : 'text-foreground',
                        )}
                      >
                        {t.type === 'income' ? '+' : '−'}
                        {formatMoney(t.amount, t.currency)}
                      </span>
                      {t.usdAmount && (
                        <span
                          className="block text-xs tabular-nums text-muted-foreground"
                          title={
                            t.usdRate
                              ? `Dólar oficial venta de ese día: ${formatMoney(t.usdRate, 'ARS')}`
                              : undefined
                          }
                        >
                          ≈ {formatMoney(t.usdAmount, 'USD')}
                          {t.usdRate && ` · dólar ${formatMoney(t.usdRate, 'ARS')}`}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        );
      })}
    </Card>
  );
}

/** Neto del día por moneda ("−$ 12.000"), solo de lo confirmado que no es de tarjeta. */
function dayTotal(items: Row[]) {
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
