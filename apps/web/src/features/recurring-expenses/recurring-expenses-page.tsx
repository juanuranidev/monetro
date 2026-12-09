import type { RecurringExpense, RecurringOccurrence } from '@monetro/shared';
import { CURRENCIES, LABELS, RECURRING_INTERVAL_LABELS, todayInBuenosAires } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  Check,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from '@/components/icons';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { formatMoney } from '@/lib/format';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TableSkeleton } from '@/components/table-skeleton';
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
import { formatDate } from '@/lib/format';
import { useLastCount } from '@/lib/last-count';
import {
  accountsQuery,
  cardsQuery,
  categoriesQuery,
  recurringExpensesQuery,
  recurringOccurrencesQuery,
  recurringSuggestionsQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

/** Pendiente en ámbar (lo que falta); vencido en rosa (lo que empeora); pagado en esmeralda. */
const STATUS = {
  pending: { label: 'Pendiente', className: 'bg-warning/15 text-warning' },
  overdue: { label: 'Vencido', className: 'bg-negative/15 text-negative' },
  paid: { label: 'Pagado', className: 'bg-primary/15 text-primary' },
} as const;

const REFRESH = [['recurring-expenses'], ['transactions'], ['balances'], ['dashboard']];

/** Fecha del vencimiento en Buenos Aires, a mediodía para que no cambie de día. */
const dueLabel = (dueDate: string) => formatDate(`${dueDate}T12:00:00-03:00`);

const pesos = (amount: string) =>
  Number(amount).toLocaleString('es-AR', { maximumFractionDigits: 2 });

export function RecurringExpensesPage() {
  const openDialog = useOpenDialog();
  const [period, setPeriod] = useState(() => todayInBuenosAires().slice(0, 7));
  const { data: expenses = [], isPending } = useQuery(recurringExpensesQuery);
  const { data: occurrences = [], isPending: loadingMonth } = useQuery(
    recurringOccurrencesQuery(period),
  );
  const skeletonRows = useLastCount(
    'monetro.recurring.count',
    isPending || loadingMonth,
    occurrences.length,
    3,
  );
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const [toDelete, setToDelete] = useState<RecurringExpense | null>(null);
  const [toUnpay, setToUnpay] = useState<RecurringOccurrence | null>(null);
  const [toPay, setToPay] = useState<RecurringOccurrence | null>(null);
  const { data: cards = [] } = useQuery(cardsQuery);
  // Antes de crear un movimiento: ¿no llegó ya por mail, Excel o Mercado Pago?
  const { data: similar = [] } = useQuery({
    ...recurringSuggestionsQuery(toPay?.id ?? ''),
    enabled: !!toPay,
  });

  const remove = useApiMutation(
    (id: string) => api(`/recurring-expenses/${id}`, { method: 'DELETE' }),
    [['recurring-expenses']],
    'Gasto recurrente eliminado',
  );
  const quickPay = useApiMutation(
    (id: string) =>
      api(`/recurring-expenses/occurrences/${id}/payment`, { method: 'POST', body: {} }),
    REFRESH,
    'Pago registrado',
  );
  const unlink = useApiMutation(
    (id: string) => api(`/recurring-expenses/occurrences/${id}/unlink`, { method: 'POST' }),
    REFRESH,
    'Pago quitado',
  );

  const byId = useMemo(() => new Map(expenses.map((e) => [e.id, e])), [expenses]);
  const accountName = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const categoryName = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const paidWith = (expense: RecurringExpense) => {
    const card = cards.find((c) => c.id === expense.creditCardId);
    if (card) return card.name;
    const account = accountName.get(expense.accountId);
    return account && `${account.emoji} ${account.name}`;
  };

  // Las monedas de las cuentas del usuario (o las que tienen gastos este mes), aunque el mes esté vacío.
  const shownCurrencies = CURRENCIES.filter(
    (c) => accounts.some((a) => a.currency === c) || occurrences.some((o) => o.currency === c),
  );
  const totals = (shownCurrencies.length ? shownCurrencies : ['ARS' as const]).map((currency) => {
    const items = occurrences.filter((o) => o.currency === currency);
    const overdue = items.filter((o) => o.status === 'overdue');
    return {
      currency,
      total: sum(items),
      overdueTotal: sum(overdue),
      count: items.length,
      overdueCount: overdue.length,
    };
  });

  return (
    <>
      <PageTutorial tutorial="gastos-recurrentes" />
      <PageHeader
        title="Gastos recurrentes"
        description="Lo que toca pagar cada mes: alquiler, expensas, gimnasio y compañía."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => openDialog({ kind: 'recurring-from-expense' })}
            >
              <RefreshCw /> Desde mis gastos
            </Button>
            <Button
              variant="outline"
              onClick={() => openDialog({ kind: 'recurring-subscription' })}
            >
              <Plus /> Agregar suscripción
            </Button>
            <Button
              data-tutorial="recurring-new"
              onClick={() => openDialog({ kind: 'recurring-expense' })}
            >
              <Plus /> Nuevo gasto recurrente
            </Button>
          </div>
        }
      />

      {isPending ? (
        <RecurringSkeleton rows={skeletonRows} />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={<CalendarClock />}
          title="Todavía no cargaste gastos recurrentes"
          description="Cargá lo que se repite y vas a ver qué falta y qué venció."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button onClick={() => openDialog({ kind: 'recurring-from-expense' })}>
                <RefreshCw /> Desde mis gastos
              </Button>
              <Button
                variant="outline"
                onClick={() => openDialog({ kind: 'recurring-subscription' })}
              >
                <Plus /> Agregar suscripción
              </Button>
              <Button variant="outline" onClick={() => openDialog({ kind: 'recurring-expense' })}>
                <Plus /> Nuevo gasto recurrente
              </Button>
            </div>
          }
        />
      ) : (
        <>
          {/* Totales a la izquierda y el mes a la derecha, en la misma fila que en movimientos y cuentas. */}
          <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
            <div
              data-tutorial="recurring-totals"
              className="grid min-w-0 flex-1 basis-full gap-1.5 sm:basis-auto md:max-w-2xl"
            >
              {totals.map((t) => (
                <div
                  key={t.currency}
                  className="flex h-9 items-center justify-between gap-x-4 rounded-lg bg-card px-3.5 text-sm whitespace-nowrap ring-1 ring-foreground/[0.06]"
                >
                  <span className="text-xs font-medium text-muted-foreground">
                    A pagar en {LABELS.currency[t.currency].toLowerCase()}
                  </span>
                  <span className="flex items-baseline gap-1.5">
                    <Money amount={t.total} currency={t.currency} className="font-medium" />
                    <span className="text-xs text-muted-foreground tabular-nums">
                      · {t.count} {t.count === 1 ? 'gasto' : 'gastos'}
                    </span>
                  </span>
                  {t.overdueCount > 0 && (
                    <span className="text-xs whitespace-nowrap text-negative tabular-nums">
                      {t.overdueCount} vencido{t.overdueCount === 1 ? '' : 's'} por{' '}
                      {pesos(String(t.overdueTotal))}
                    </span>
                  )}
                </div>
              ))}
            </div>
            <div data-tutorial="recurring-period" className="ml-auto">
              <MonthPicker value={period} onChange={setPeriod} />
            </div>
          </div>

          {loadingMonth ? (
            <RecurringSkeleton rows={skeletonRows} />
          ) : (
            <Card data-tutorial="recurring-list" className="gap-0 overflow-hidden py-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5">Vence</TableHead>
                    <TableHead>Gasto</TableHead>
                    <TableHead>Se paga con</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Previsto</TableHead>
                    <TableHead className="text-right">Pagado</TableHead>
                    <TableHead className="w-12" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {occurrences.map((o) => {
                    const expense = byId.get(o.recurringExpenseId);
                    const category = expense?.categoryId
                      ? categoryName.get(expense.categoryId)
                      : undefined;
                    return (
                      <OccurrenceRow
                        key={o.id}
                        occurrence={o}
                        paidWith={expense && paidWith(expense)}
                        detail={[
                          expense && expense.intervalMonths > 1
                            ? RECURRING_INTERVAL_LABELS[expense.intervalMonths]
                            : null,
                          category?.name,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                        onQuickPay={() => setToPay(o)}
                        onPayOther={() =>
                          openDialog({ kind: 'recurring-payment', occurrence: o, mode: 'create' })
                        }
                        onLink={() =>
                          openDialog({ kind: 'recurring-payment', occurrence: o, mode: 'link' })
                        }
                        onUnpay={() => setToUnpay(o)}
                        onEdit={() => {
                          if (expense) openDialog({ kind: 'recurring-expense', expense });
                        }}
                        onDelete={() => {
                          if (expense) setToDelete(expense);
                        }}
                      />
                    );
                  })}
                  {occurrences.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                        Ningún gasto recurrente toca pagar en este mes.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </Card>
          )}
        </>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={`Eliminar "${toDelete?.name ?? ''}"`}
        description="Deja de aparecer en todos los meses. Los movimientos que ya registraste no se tocan."
        confirmLabel="Eliminar"
        onConfirm={() => (toDelete ? remove.mutateAsync(toDelete.id) : Promise.resolve())}
      />
      <ConfirmDialog
        open={!!toPay}
        onOpenChange={(open) => !open && setToPay(null)}
        title={`Pagar "${toPay?.name ?? ''}"`}
        description={
          toPay
            ? `${
                similar[0]
                  ? `Ojo: este mes ya hay un movimiento parecido, "${similar[0].description}" por ${formatMoney(similar[0].amount, similar[0].currency)}. Si es este pago, cancelá y usá "Vincular un movimiento que ya existe". `
                  : ''
              }Se crea un movimiento de gasto por ${formatMoney(toPay.amount, toPay.currency)}${
                byId.get(toPay.recurringExpenseId)
                  ? ` en ${paidWith(byId.get(toPay.recurringExpenseId)!) ?? 'su cuenta'}`
                  : ''
              }, y el vencimiento queda pagado. Si el monto o la fecha cambian, usá "Pagar con otro monto o fecha".`
            : ''
        }
        confirmLabel="Pagar"
        destructive={false}
        onConfirm={() => (toPay ? quickPay.mutateAsync(toPay.id) : Promise.resolve())}
      />
      <ConfirmDialog
        open={!!toUnpay}
        onOpenChange={(open) => !open && setToUnpay(null)}
        title={`Quitar el pago de "${toUnpay?.name ?? ''}"`}
        description={
          toUnpay?.paymentCreatedTransaction
            ? 'Se borra el movimiento que creó este pago y el vencimiento vuelve a pendiente.'
            : 'El movimiento vinculado no se borra: solo se desvincula y el vencimiento vuelve a pendiente.'
        }
        confirmLabel="Quitar pago"
        onConfirm={() => (toUnpay ? unlink.mutateAsync(toUnpay.id) : Promise.resolve())}
      />
    </>
  );
}

function RecurringSkeleton({ rows }: { rows: number }) {
  return (
    <TableSkeleton
      rows={rows}
      rowHeight={44}
      columns={[
        { label: 'Vence', width: 'w-16' },
        { label: 'Gasto', width: 'w-32' },
        { label: 'Se paga con', width: 'w-24' },
        { label: 'Estado', width: 'w-16' },
        { label: 'Previsto', width: 'w-20', right: true },
        { label: 'Pagado', width: 'w-20', right: true },
        { label: '', width: '' },
      ]}
    />
  );
}

function sum(items: RecurringOccurrence[]) {
  return items.reduce((acc, o) => acc + Number(o.amount), 0);
}

function OccurrenceRow({
  occurrence: o,
  paidWith,
  detail,
  onQuickPay,
  onPayOther,
  onLink,
  onUnpay,
  onEdit,
  onDelete,
}: {
  occurrence: RecurringOccurrence;
  paidWith: string | undefined;
  detail: string;
  onQuickPay: () => void;
  onPayOther: () => void;
  onLink: () => void;
  onUnpay: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const paid = o.status === 'paid';
  const status = STATUS[o.status];
  return (
    <TableRow>
      <TableCell className="pl-5 tabular-nums">{dueLabel(o.dueDate)}</TableCell>
      <TableCell>
        <p className="font-medium">{o.name}</p>
        {detail && <p className="text-xs text-muted-foreground">{detail}</p>}
      </TableCell>
      <TableCell className="text-muted-foreground">{paidWith ?? '—'}</TableCell>
      <TableCell>
        <Badge variant="secondary" className={cn('font-normal', status.className)}>
          {status.label}
        </Badge>
      </TableCell>
      <TableCell className="text-right">
        <Money amount={o.amount} currency={o.currency} className="font-medium" />
      </TableCell>
      <TableCell className="text-right tabular-nums">
        {paid && o.paidAmount !== null ? (
          <Money
            amount={o.paidAmount}
            currency={o.currency}
            className={cn(Number(o.paidAmount) !== Number(o.amount) && 'text-warning')}
          />
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="pr-3">
        <div className="flex items-center justify-end gap-1">
          {!paid && (
            <Button size="sm" onClick={onQuickPay}>
              <Check /> Pagar
            </Button>
          )}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Acciones de ${o.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-max min-w-56 whitespace-nowrap">
              {paid ? (
                <DropdownMenuItem onSelect={onUnpay}>Quitar pago</DropdownMenuItem>
              ) : (
                <>
                  <DropdownMenuItem onSelect={onPayOther}>
                    Pagar con otro monto o fecha
                  </DropdownMenuItem>
                  <DropdownMenuItem onSelect={onLink}>
                    Vincular un movimiento que ya existe
                  </DropdownMenuItem>
                </>
              )}
              <DropdownMenuItem onSelect={onEdit}>
                <Pencil /> Editar gasto
              </DropdownMenuItem>
              <DropdownMenuItem variant="destructive" onSelect={onDelete}>
                <Trash2 /> Eliminar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </TableCell>
    </TableRow>
  );
}
