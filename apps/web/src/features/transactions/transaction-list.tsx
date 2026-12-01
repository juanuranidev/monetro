import type { TransactionListItem } from '@monetro/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, Pencil, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { formatDate, formatMoney, toDateInput, todayInput } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';

type Row = TransactionListItem;

/**
 * Movimientos en tabla. Cada fila muestra el dólar oficial (venta) de su día y su monto en USD.
 * Acciones: editar (abre el formulario con todos los datos), cargar la cotización del día si
 * falta (fechas pasadas) y eliminar. Con `balanceAfter` (listado de una cuenta) hay columna de saldo.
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

  const showBalance = transactions.some((t) => t.balanceAfter != null);

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead className="pl-5">Fecha</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Cuenta</TableHead>
              <TableHead className="text-right">Monto</TableHead>
              <TableHead className="text-right">Dólar oficial</TableHead>
              <TableHead className="text-right">USD</TableHead>
              {showBalance && <TableHead className="text-right">Saldo</TableHead>}
              <TableHead className="pr-5 text-right">
                <span className="sr-only">Acciones</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {transactions.map((t) => {
              const day = toDateInput(t.occurredAt);
              const category = categories.find((c) => c.id === t.categoryId);
              const account = accounts.find((a) => a.id === t.accountId);
              const card = cards.find((c) => c.id === t.creditCardId);
              const pending = t.status === 'pending_review';
              return (
                <TableRow key={t.id} className={cn(pending && 'bg-warning/[0.04]')}>
                  <TableCell className="pl-5 tabular-nums text-muted-foreground">
                    {formatDate(day)}
                  </TableCell>
                  <TableCell className="max-w-[260px]">
                    <span className="flex items-center gap-2">
                      <span className="truncate font-medium">{t.description}</span>
                      {pending && (
                        <Badge variant="outline" className="border-warning/50 text-warning">
                          Pendiente
                        </Badge>
                      )}
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {category ? `${category.emoji} ${category.name}` : 'Sin categoría'}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {[card?.name ?? account?.name].filter(Boolean).join(' · ')}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-right font-semibold tabular-nums',
                      t.type === 'income' ? 'text-positive' : 'text-foreground',
                    )}
                  >
                    {t.type === 'income' ? '+' : '−'}
                    {formatMoney(t.amount, t.currency)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.usdRate ? (
                      <span className="grid justify-items-end">
                        <span>{formatMoney(t.usdRate, 'ARS')}</span>
                        {t.usdRateDate !== day && (
                          <span className="text-xs text-muted-foreground">
                            del {formatDate(t.usdRateDate ?? day)}
                          </span>
                        )}
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">
                    {t.usdAmount ? (
                      formatMoney(t.usdAmount, 'USD')
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  {showBalance && (
                    <TableCell className="text-right tabular-nums">
                      {t.balanceAfter != null ? (
                        <Money amount={t.balanceAfter} currency={t.currency} />
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell className="pr-5">
                    <RowActions
                      transaction={t}
                      day={day}
                      onEdit={() => openDialog({ kind: 'transaction', transaction: t })}
                    />
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

/** Botones de una fila: editar, cargar la cotización del día si falta y eliminar. */
function RowActions({
  transaction: t,
  day,
  onEdit,
}: {
  transaction: Row;
  day: string;
  onEdit: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const queryClient = useQueryClient();
  const remove = useApiMutation(
    () => api(`/transactions/${t.id}`, { method: 'DELETE' }),
    [['transactions'], ['balances'], ['dashboard']],
    'Movimiento borrado',
  );
  // Solo fechas pasadas: el dólar de hoy lo trae la API a diario.
  const missingRate = day < todayInput() && (!t.usdRate || t.usdRateDate !== day);
  const loadRate = useMutation({
    mutationFn: () =>
      api<{ fetched: number; unavailable: number }>('/currencies/exchange-rates/load', {
        method: 'POST',
        body: { casa: 'oficial', from: day, to: day },
      }),
    onSuccess: async (res) => {
      if (res.fetched > 0) toast.success(`Cotización del dólar cargada para ${formatDate(day)}`);
      else toast.error(`La API no tiene cotización del dólar para ${formatDate(day)}`);
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
    onError: (err) => toast.error((err as Error).message),
  });

  return (
    <div className="flex justify-end gap-1">
      {missingRate && (
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Cargar cotización del dólar de ${formatDate(day)}`}
          title="Cargar la cotización del dólar de ese día"
          disabled={loadRate.isPending}
          onClick={() => loadRate.mutate()}
        >
          <Coins />
        </Button>
      )}
      <Button variant="ghost" size="icon" aria-label="Editar movimiento" onClick={onEdit}>
        <Pencil />
      </Button>
      <Button
        variant="ghost"
        size="icon"
        aria-label="Eliminar movimiento"
        onClick={() => setConfirm(true)}
      >
        <Trash2 />
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="¿Borrar este movimiento?"
        description={`«${t.description}» se borra. Si tenía un plazo fijo o una regla asociada, eso no se deshace solo.`}
        onConfirm={() => remove.mutateAsync(undefined)}
      />
    </div>
  );
}

function ListSkeleton() {
  return (
    <Card className="gap-0 divide-y py-0" aria-busy="true" aria-label="Cargando movimientos">
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-4 w-48" />
          <div className="ml-auto">
            <Skeleton className="h-4 w-24" />
          </div>
        </div>
      ))}
    </Card>
  );
}
