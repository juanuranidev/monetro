import type { RecurringExpense, RecurringOccurrence } from '@monetro/shared';
import { CURRENCIES, LABELS, todayInBuenosAires } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import {
  CalendarClock,
  Check,
  ChevronLeft,
  ChevronRight,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Money } from '@/components/money';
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
import { formatDate } from '@/lib/format';
import {
  accountsQuery,
  categoriesQuery,
  recurringExpensesQuery,
  recurringOccurrencesQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Pendiente en ámbar (lo que falta); vencido en rosa (lo que empeora); pagado en esmeralda. */
const STATUS = {
  pending: { label: 'Pendiente', className: 'bg-warning/15 text-warning' },
  overdue: { label: 'Vencido', className: 'bg-negative/15 text-negative' },
  paid: { label: 'Pagado', className: 'bg-primary/15 text-primary' },
} as const;

const REFRESH = [['recurring-expenses'], ['transactions'], ['balances'], ['dashboard']];

/** "AAAA-MM" corrido `n` meses. */
const shiftPeriod = (period: string, n: number) => {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

/** "Diciembre de 2026": mayúscula solo en la primera letra. */
const monthLabel = (period: string) => {
  const text = new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${period}-01T00:00:00Z`));
  return text.charAt(0).toUpperCase() + text.slice(1);
};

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
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const [toDelete, setToDelete] = useState<RecurringExpense | null>(null);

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

  const totals = CURRENCIES.map((currency) => {
    const items = occurrences.filter((o) => o.currency === currency);
    const overdue = items.filter((o) => o.status === 'overdue');
    return {
      currency,
      total: sum(items),
      overdueTotal: sum(overdue),
      count: items.length,
      overdueCount: overdue.length,
    };
  }).filter((t) => t.count > 0);

  return (
    <>
      <PageHeader
        title="Gastos recurrentes"
        description="Lo que toca pagar cada mes: alquiler, expensas, gimnasio y compañía."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              variant="outline"
              onClick={() => openDialog({ kind: 'recurring-subscription' })}
            >
              <Plus /> Agregar suscripción
            </Button>
            <Button onClick={() => openDialog({ kind: 'recurring-expense' })}>
              <Plus /> Nuevo gasto recurrente
            </Button>
          </div>
        }
      />

      {isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={<CalendarClock />}
          title="Todavía no cargaste gastos recurrentes"
          description="Cargá lo que pagás todos los meses y vas a ver qué falta y qué venció."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                onClick={() => openDialog({ kind: 'recurring-subscription' })}
              >
                <Plus /> Agregar suscripción
              </Button>
              <Button onClick={() => openDialog({ kind: 'recurring-expense' })}>
                <Plus /> Nuevo gasto recurrente
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <div className="mb-6 flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Mes anterior"
              onClick={() => setPeriod((p) => shiftPeriod(p, -1))}
            >
              <ChevronLeft />
            </Button>
            <span className="min-w-40 text-center text-sm font-medium">{monthLabel(period)}</span>
            <Button
              variant="outline"
              size="icon"
              aria-label="Mes siguiente"
              onClick={() => setPeriod((p) => shiftPeriod(p, 1))}
            >
              <ChevronRight />
            </Button>
          </div>

          {totals.length > 0 && (
            <div className="mb-6 grid w-full max-w-2xl gap-1.5">
              {totals.map((t) => (
                <div
                  key={t.currency}
                  className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-card px-3.5 py-2 text-sm ring-1 ring-foreground/[0.06]"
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
          )}

          {loadingMonth ? (
            <Skeleton className="h-64 rounded-xl" />
          ) : (
            <Card data-tutorial="recurring-list" className="gap-0 overflow-hidden py-0">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="pl-5">Vence</TableHead>
                    <TableHead>Gasto</TableHead>
                    <TableHead>Cuenta</TableHead>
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
                        account={expense ? accountName.get(expense.accountId) : undefined}
                        categoryLabel={category ? `${category.emoji} ${category.name}` : null}
                        onQuickPay={() => quickPay.mutate(o.id)}
                        onPayOther={() =>
                          openDialog({ kind: 'recurring-payment', occurrence: o, mode: 'create' })
                        }
                        onLink={() =>
                          openDialog({ kind: 'recurring-payment', occurrence: o, mode: 'link' })
                        }
                        onUnpay={() => unlink.mutate(o.id)}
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
    </>
  );
}

function sum(items: RecurringOccurrence[]) {
  return items.reduce((acc, o) => acc + Number(o.amount), 0);
}

function OccurrenceRow({
  occurrence: o,
  account,
  categoryLabel,
  onQuickPay,
  onPayOther,
  onLink,
  onUnpay,
  onEdit,
  onDelete,
}: {
  occurrence: RecurringOccurrence;
  account: { name: string; emoji: string } | undefined;
  categoryLabel: string | null;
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
        {categoryLabel && <p className="text-xs text-muted-foreground">{categoryLabel}</p>}
      </TableCell>
      <TableCell className="text-muted-foreground">
        {account ? `${account.emoji} ${account.name}` : '—'}
      </TableCell>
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
