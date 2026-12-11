import { RULE_ACTION_LABELS, type TransactionDetails } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Search } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
  mercadopago: 'Mercado Pago',
};

/**
 * Detalle de un movimiento, solo lectura: el monto como dato principal, los datos del movimiento,
 * el valor del dólar ese día y las reglas que se le aplicaron, con su estado actual.
 */
export function TransactionDetailDialog({
  transactionId,
  onOpenChange,
}: {
  transactionId: string | null;
  onOpenChange: (open: boolean) => void;
}) {
  // Al abrir la otra pata de una transferencia, se muestra esa sin cerrar el diálogo. Vale solo para el
  // movimiento desde el que se abrió: si el padre cambia de movimiento, la navegación queda descartada.
  const [hop, setHop] = useState<{ from: string; to: string } | null>(null);
  const shownId = transactionId !== null && hop?.from === transactionId ? hop.to : transactionId;
  const open = transactionId !== null;
  const { data, isPending } = useQuery({
    queryKey: ['transaction-details', shownId],
    queryFn: () => api<TransactionDetails>(`/transactions/${shownId}/details`),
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
  const isIncome = t?.type === 'income';

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="gap-0 p-0 sm:max-w-lg">
        {isPending || !data || !t ? (
          <div className="grid gap-3 p-6">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-24 w-full" />
          </div>
        ) : (
          <>
            {/* Cabecera: el monto manda; tipo, descripción y fecha alrededor. */}
            <DialogHeader className="gap-3 px-6 pt-6 pb-5">
              <div className="flex items-center gap-2">
                <span
                  className={cn(
                    'grid size-7 place-items-center rounded-full',
                    isIncome ? 'bg-positive/15 text-positive' : 'bg-negative/15 text-negative',
                  )}
                >
                  {isIncome ? (
                    <ArrowDownLeft className="size-4" />
                  ) : (
                    <ArrowUpRight className="size-4" />
                  )}
                </span>
                <span className="text-xs font-medium text-muted-foreground">
                  {isIncome ? 'Ingreso' : 'Gasto'}
                </span>
              </div>
              <DialogTitle className="text-4xl font-semibold tracking-tight tabular-nums">
                <span className={cn(isIncome ? 'text-positive' : 'text-foreground')}>
                  {isIncome ? '+' : '−'}
                  {formatMoney(t.amount, t.currency)}
                </span>
              </DialogTitle>
              <DialogDescription className="text-sm text-foreground">
                {t.description}
                <span className="text-muted-foreground"> · {day ? formatDate(day) : ''}</span>
              </DialogDescription>
            </DialogHeader>

            <div className="grid gap-6 border-t bg-muted/20 px-6 py-5 text-sm">
              <dl className="grid grid-cols-2 gap-x-6 gap-y-4">
                <Field label="Categoría">{category ? category.name : 'Sin categoría'}</Field>
                <Field label="Cuenta">{account?.name ?? '—'}</Field>
                {card && <Field label="Tarjeta">{card.name}</Field>}
                <Field label="Estado">
                  {t.status === 'pending_review' ? (
                    <Badge variant="outline" className="border-warning/50 text-warning">
                      Pendiente de revisar
                    </Badge>
                  ) : (
                    'Confirmado'
                  )}
                </Field>
                <Field label="Origen">{SOURCE_LABELS[t.source]}</Field>
                <Field label="Estadísticas">{t.excludeFromStats ? 'Excluido' : 'Incluido'}</Field>
              </dl>

              {data.linkedLeg && (
                <section className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/[0.06]">
                  <h3 className="text-xs font-medium text-muted-foreground">
                    Transferencia vinculada
                  </h3>
                  <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
                    <Field label="Cuenta">
                      {accounts.find((a) => a.id === data.linkedLeg?.accountId)?.name ?? '—'}
                    </Field>
                    <Field label="Fecha">
                      {formatDate(toDateInput(data.linkedLeg.occurredAt))}
                    </Field>
                    <Field label="Monto">
                      {data.linkedLeg.type === 'income' ? '+' : '−'}
                      {formatMoney(data.linkedLeg.amount, data.linkedLeg.currency)}
                    </Field>
                    <Field label="Descripción">{data.linkedLeg.description}</Field>
                  </dl>
                  <Button
                    variant="outline"
                    size="sm"
                    className="justify-self-start"
                    onClick={() =>
                      setHop({ from: transactionId ?? '', to: data.linkedLeg?.id ?? '' })
                    }
                  >
                    Ver el otro movimiento
                  </Button>
                </section>
              )}

              {/* Valor del dólar ese día: si no hay dato de ese día, se muestra el último publicado. */}
              <section className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/[0.06]">
                <div className="grid gap-0.5">
                  <h3 className="text-xs font-medium text-muted-foreground">
                    Valor del dólar ese día
                  </h3>
                  {data.usd.rate ? (
                    <span className="text-lg font-semibold tabular-nums">
                      {formatMoney(data.usd.rate, 'ARS')}
                      <span className="ml-1 text-xs font-normal text-muted-foreground">venta</span>
                    </span>
                  ) : (
                    <span className="text-muted-foreground">Sin cotización guardada</span>
                  )}
                  {data.usd.rate && data.usd.rateDate !== day && (
                    <span className="text-xs text-muted-foreground">
                      Ese día no hay dato: se muestra el último publicado, del{' '}
                      {formatDate(data.usd.rateDate ?? '')}.
                    </span>
                  )}
                </div>
                <div className="flex items-end justify-between gap-3">
                  <div className="grid gap-0.5">
                    <span className="text-xs text-muted-foreground">Equivalente en USD</span>
                    {data.usd.amount ? (
                      <span className="font-semibold tabular-nums">
                        {formatMoney(data.usd.amount, 'USD')}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </div>
                  {data.usd.rateDate !== day && (
                    <Button variant="outline" size="sm" disabled title="Disponible próximamente">
                      <Search /> Buscar cotización
                    </Button>
                  )}
                </div>
                {data.usd.rateDate !== day && (
                  <span className="text-xs text-muted-foreground">
                    La búsqueda de cotizaciones por fecha llega pronto. Hasta entonces, el
                    equivalente usa el último valor publicado.
                  </span>
                )}
              </section>

              <section className="grid gap-2">
                <h3 className="text-xs font-medium text-muted-foreground">Reglas aplicadas</h3>
                {data.appliedRules.length === 0 ? (
                  <p className="text-muted-foreground">
                    Sin registro: el movimiento es anterior a guardar las reglas aplicadas.
                  </p>
                ) : (
                  <ul className="grid gap-2">
                    {data.appliedRules.map((r) => (
                      <li
                        key={r.ruleId}
                        className="grid gap-1 rounded-lg bg-card p-3 ring-1 ring-foreground/[0.06]"
                      >
                        <span className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-medium">{r.name}</span>
                          <span className="flex gap-1">
                            {r.changedSince && <Badge variant="outline">Cambió después</Badge>}
                            <Badge
                              variant="outline"
                              className={cn(
                                r.status === 'active' && 'border-positive/50 text-positive',
                                r.status !== 'active' && 'text-muted-foreground',
                              )}
                            >
                              {r.status === 'active'
                                ? 'Activa'
                                : r.status === 'disabled'
                                  ? 'Desactivada'
                                  : 'Eliminada'}
                            </Badge>
                          </span>
                        </span>
                        {r.kinds.map((k) => (
                          <span key={k} className="text-xs text-muted-foreground">
                            {RULE_ACTION_LABELS[k]}
                          </span>
                        ))}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid content-start gap-1">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}
