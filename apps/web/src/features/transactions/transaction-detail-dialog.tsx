import { RULE_ACTION_LABELS, type TransactionDetails } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Badge } from '@/components/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { api } from '@/lib/api';
import { formatDate, formatMoney, toDateInput } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';

const SOURCE_LABELS = {
  manual: 'Manual',
  email: 'Mail del banco',
  adjustment: 'Ajuste de saldo',
  statement: 'Resumen de tarjeta',
};

/**
 * Detalle de un movimiento, solo lectura: monto, dólar oficial del día y las reglas que
 * coinciden hoy (aproximado: la API no guarda cuáles se aplicaron al crearlo).
 */
export function TransactionDetailDialog({
  transactionId,
  onOpenChange,
}: {
  transactionId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  const open = transactionId !== null;
  const { data, isPending } = useQuery({
    queryKey: ['transaction-details', transactionId],
    queryFn: () => api<TransactionDetails>(`/transactions/${transactionId}/details`),
    enabled: open,
  });
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);

  const t = data?.transaction;
  const day = t ? toDateInput(t.occurredAt) : null;
  const category = categories.find((c) => c.id === t?.categoryId);
  const account = accounts.find((a) => a.id === t?.accountId);
  const card = cards.find((c) => c.id === t?.creditCardId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t?.description ?? 'Movimiento'}</DialogTitle>
          <DialogDescription>{day ? formatDate(day) : 'Cargando…'}</DialogDescription>
        </DialogHeader>

        {isPending || !data || !t ? (
          <div className="grid gap-3">
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <div className="grid gap-5 text-sm">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
              <Field label="Monto">
                <span
                  className={cn(
                    'font-semibold tabular-nums',
                    t.type === 'income' && 'text-positive',
                  )}
                >
                  {t.type === 'income' ? '+' : '−'}
                  {formatMoney(t.amount, t.currency)}
                </span>
              </Field>
              <Field label="Tipo">{t.type === 'income' ? 'Ingreso' : 'Gasto'}</Field>
              <Field label="Categoría">
                {category ? `${category.emoji} ${category.name}` : 'Sin categoría'}
              </Field>
              <Field label="Cuenta">{account?.name ?? '—'}</Field>
              {card && <Field label="Tarjeta">{card.name}</Field>}
              <Field label="Estado">
                {t.status === 'pending_review' ? 'Pendiente de revisar' : 'Confirmado'}
              </Field>
              <Field label="Origen">{SOURCE_LABELS[t.source]}</Field>
              <Field label="Cuenta para estadísticas">
                {t.excludeFromStats ? 'Excluido' : 'Incluido'}
              </Field>
              <Field label="Dólar oficial (venta)">
                {data.usd.rate ? (
                  <span className="grid">
                    <span className="tabular-nums">{formatMoney(data.usd.rate, 'ARS')}</span>
                    {data.usd.rateDate !== day && (
                      <span className="text-xs text-muted-foreground">
                        último publicado, del {formatDate(data.usd.rateDate ?? '')}
                      </span>
                    )}
                  </span>
                ) : (
                  <span className="text-muted-foreground">Sin cotización guardada</span>
                )}
              </Field>
              <Field label="Equivalente en USD">
                {data.usd.amount ? (
                  <span className="tabular-nums">{formatMoney(data.usd.amount, 'USD')}</span>
                ) : (
                  <span className="text-muted-foreground">—</span>
                )}
              </Field>
            </dl>

            <section className="grid gap-2">
              <h3 className="text-xs font-medium text-muted-foreground">
                Reglas que coinciden hoy (aproximado)
              </h3>
              {data.rules.length === 0 ? (
                <p className="text-muted-foreground">Ninguna regla coincide con este movimiento.</p>
              ) : (
                <ul className="grid gap-2">
                  {data.rules.map((r) => (
                    <li
                      key={r.id}
                      className="grid gap-1 rounded-lg p-3 ring-1 ring-foreground/[0.06]"
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="font-medium">{r.name}</span>
                        <Badge
                          variant="outline"
                          className={cn(
                            r.applies
                              ? 'border-positive/50 text-positive'
                              : 'text-muted-foreground',
                          )}
                        >
                          {r.applies ? 'Aplica' : 'La gana otra regla'}
                        </Badge>
                      </span>
                      {r.actions.map((a, i) => (
                        <span key={i} className="text-xs text-muted-foreground">
                          {RULE_ACTION_LABELS[a.type]}
                          {a.type === 'set_category' &&
                            `: ${categories.find((c) => c.id === a.categoryId)?.name ?? 'categoría borrada'}`}
                          {a.type === 'set_description' && `: “${a.value}”`}
                        </span>
                      ))}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
