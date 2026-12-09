import type { CategoryIconKey } from '@monetro/shared';
import { CategoryCombobox } from '@/components/category-combobox';
import { CategoryIcon } from '@/components/category-icon';
import type { TransactionListItem } from '@monetro/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  ArrowsLeftRight,
  ChartOff,
  Coins,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
} from '@/components/icons';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { draftFromTransaction } from '@/features/recurring-expenses/from-expenses';
import { LinkTransferDialog } from './link-transfer-dialog';
import { api } from '@/lib/api';
import { formatDate, formatDateInList, toDateInput, todayInput } from '@/lib/format';
import {
  accountsQuery,
  cardsQuery,
  categoriesQuery,
  settingsQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';
import { MovementAmount, MovementDescription } from './movement-cells';
import { TransactionDetailDialog } from './transaction-detail-dialog';

type Row = TransactionListItem;

/**
 * Ids que llegaron con un refresco (una alta, una importación). Solo cuenta si ya había filas y
 * alguna sigue en la lista: un cambio de página o de filtro no marca nada. La marca dura 1,2 s.
 */
function useFreshIds(ids: string[]) {
  const previous = useRef<Set<string> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const key = ids.join(',');
  useEffect(() => {
    const before = previous.current;
    previous.current = new Set(ids);
    if (!before || !ids.some((id) => before.has(id))) return;
    const added = ids.filter((id) => !before.has(id));
    if (added.length === 0) return;
    setFresh(new Set(added));
    const timer = setTimeout(() => setFresh(new Set()), 1200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- se compara por la clave de ids
  }, [key]);
  return fresh;
}

/**
 * Movimientos en tabla, en pesos. Cada fila tiene un menú de opciones: ver detalles (incluye el
 * dólar del día y las reglas), editar, cargar el dólar del día si falta (fechas pasadas) y eliminar.
 * Con `balanceAfter` (listado de una cuenta) hay columna de saldo.
 */
export function TransactionList({
  transactions,
  loading,
  empty,
  hideAccount,
}: {
  transactions: Row[];
  loading?: boolean;
  empty?: React.ReactNode;
  /** En la vista de una cuenta no hace falta la columna Cuenta: ya se sabe cuál es. */
  hideAccount?: boolean;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: settings } = useQuery(settingsQuery);
  const openDialog = useOpenDialog();
  const [detailId, setDetailId] = useState<string | null>(null);
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  // Movimientos marcados para cambiarles la categoría de una vez.
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const selectedIds = transactions.filter((t) => selected.has(t.id)).map((t) => t.id);
  const allSelected = transactions.length > 0 && selectedIds.length === transactions.length;
  const setStats = useApiMutation(
    (excludeFromStats: boolean) =>
      api<{ updated: number }>('/transactions/set-stats', {
        method: 'POST',
        body: { ids: selectedIds, excludeFromStats },
      }),
    [['transactions'], ['dashboard'], ['balances']],
    'Estadísticas actualizadas',
  );
  const setCategory = useApiMutation(
    (categoryId: string | null) =>
      api<{ updated: number }>('/transactions/set-category', {
        method: 'POST',
        body: { ids: selectedIds, categoryId },
      }),
    [['transactions'], ['dashboard']],
    'Categoría actualizada',
  );
  // Pendientes que se ven en esta lista (la página actual del listado).
  const pendingIds = transactions.filter((t) => t.status === 'pending_review').map((t) => t.id);
  const confirmAll = useApiMutation(
    () =>
      api<{ confirmed: number }>('/transactions/confirm-pending', {
        method: 'POST',
        body: { ids: pendingIds },
      }),
    [['transactions'], ['balances'], ['dashboard']],
    'Pendientes confirmados',
  );

  const fresh = useFreshIds(transactions.map((t) => t.id));

  if (loading) return <ListSkeleton />;
  if (transactions.length === 0) return <>{empty}</>;

  const showBalance = transactions.some((t) => t.balanceAfter != null);
  // Descripción completa (varias líneas) o recortada en una.
  const fullDescriptions = !!settings?.fullDescriptions;

  return (
    <>
      <Card className="gap-0 overflow-hidden py-0">
        {selectedIds.length > 0 && (
          <div className="fixed bottom-6 left-1/2 z-40 flex w-max max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center justify-center gap-3 rounded-2xl border bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg">
            <span>
              {selectedIds.length === 1 ? '1 seleccionado' : `${selectedIds.length} seleccionados`}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <CategoryCombobox
                align="end"
                emptyLabel="Sin categoría"
                onSelect={(id) =>
                  setCategory.mutate(id, { onSuccess: () => setSelected(new Set()) })
                }
              >
                <Button size="sm" variant="outline" disabled={setCategory.isPending}>
                  Asignar categoría
                </Button>
              </CategoryCombobox>
              <Button
                size="sm"
                variant="outline"
                disabled={setStats.isPending}
                onClick={() => setStats.mutate(false, { onSuccess: () => setSelected(new Set()) })}
              >
                Contar en estadísticas
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={setStats.isPending}
                onClick={() => setStats.mutate(true, { onSuccess: () => setSelected(new Set()) })}
              >
                Excluir de estadísticas
              </Button>
              <Button size="sm" variant="destructive" onClick={() => setSelected(new Set())}>
                Cancelar
              </Button>
            </div>
          </div>
        )}
        {pendingIds.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b bg-warning/[0.04] px-5 py-2.5 text-sm">
            <span className="text-muted-foreground">
              {pendingIds.length === 1
                ? '1 movimiento pendiente de revisar'
                : `${pendingIds.length} movimientos pendientes de revisar`}
            </span>
            <Button size="sm" variant="outline" onClick={() => setConfirmAllOpen(true)}>
              Confirmar {pendingIds.length === 1 ? 'pendiente' : 'todos los pendientes'}
            </Button>
          </div>
        )}
        {/* Celular: lista de dos líneas (descripción y categoría; monto y fecha). */}
        <ul className="divide-y md:hidden">
          {transactions.map((t) => {
            const day = toDateInput(t.occurredAt);
            const category = categories.find((c) => c.id === t.categoryId);
            const pending = t.status === 'pending_review';
            return (
              <li
                key={t.id}
                className={cn(
                  'flex min-h-13 items-center gap-3 px-4 py-2',
                  pending && 'bg-warning/[0.04]',
                  fresh.has(t.id) && 'animate-row-flash',
                )}
              >
                <Checkbox
                  aria-label={`Seleccionar ${t.description}`}
                  checked={selected.has(t.id)}
                  onCheckedChange={(checked) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (checked) next.add(t.id);
                      else next.delete(t.id);
                      return next;
                    })
                  }
                />
                <div className="grid min-w-0 flex-1 gap-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <MovementDescription text={t.description} />
                    {pending && (
                      <Badge variant="outline" className="border-warning/50 text-warning">
                        Pendiente
                      </Badge>
                    )}
                    {t.transferLinkId && (
                      <StatusMark icon={ArrowsLeftRight} label={TRANSFER_LINK} />
                    )}
                  </span>
                  <span className="truncate text-xs text-muted-foreground">
                    {category ? (
                      <CategoryName category={category} />
                    ) : (
                      <CategoryPicker transaction={t} />
                    )}
                  </span>
                </div>
                <div className="grid shrink-0 justify-items-end gap-0.5">
                  <span
                    className={cn(
                      'text-right font-semibold tabular-nums',
                      t.type === 'income' ? 'text-positive' : 'text-foreground',
                    )}
                  >
                    <MovementAmount type={t.type} amount={t.amount} currency={t.currency} />
                  </span>
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {formatDateInList(day)}
                  </span>
                </div>
                <RowMenu
                  transaction={t}
                  day={day}
                  onDetails={() => setDetailId(t.id)}
                  onEdit={() => openDialog({ kind: 'transaction', transaction: t })}
                  accountName={(id) => accounts.find((a) => a.id === id)?.name ?? ''}
                />
              </li>
            );
          })}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <Table className="xl:table-fixed">
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead className="w-12 pl-5">
                  <Checkbox
                    aria-label="Seleccionar todos los movimientos de la lista"
                    checked={allSelected}
                    onCheckedChange={(checked) =>
                      setSelected(checked ? new Set(transactions.map((t) => t.id)) : new Set())
                    }
                  />
                </TableHead>
                <TableHead className="w-24">Fecha</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead className="w-44 text-right">Monto</TableHead>
                <TableHead className="w-48">Categoría</TableHead>
                {!hideAccount && <TableHead className="w-44">Cuenta</TableHead>}
                {showBalance && <TableHead className="w-44 text-right">Saldo</TableHead>}
                <TableHead className="w-16 pr-5 text-right">
                  <span className="sr-only">Opciones</span>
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
                  <TableRow
                    key={t.id}
                    className={cn(
                      pending && 'bg-warning/[0.04]',
                      fresh.has(t.id) && 'animate-row-flash',
                    )}
                  >
                    <TableCell className="pl-5">
                      <Checkbox
                        aria-label={`Seleccionar ${t.description}`}
                        checked={selected.has(t.id)}
                        onCheckedChange={(checked) =>
                          setSelected((prev) => {
                            const next = new Set(prev);
                            if (checked) next.add(t.id);
                            else next.delete(t.id);
                            return next;
                          })
                        }
                      />
                    </TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">
                      {formatDateInList(day)}
                    </TableCell>
                    <TableCell
                      className={
                        fullDescriptions ? 'min-w-[160px] whitespace-normal' : 'max-w-[300px]'
                      }
                    >
                      <span
                        className={cn('flex items-center gap-2', fullDescriptions && 'flex-wrap')}
                      >
                        <MovementDescription text={t.description} />
                        {pending && (
                          <Badge variant="outline" className="border-warning/50 text-warning">
                            Pendiente
                          </Badge>
                        )}
                        {countsOutOfStats(t) && <StatusMark icon={ChartOff} label={NOT_IN_STATS} />}
                        {t.transferLinkId && (
                          <StatusMark icon={ArrowsLeftRight} label={TRANSFER_LINK} />
                        )}
                      </span>
                    </TableCell>
                    <TableCell
                      className={cn(
                        'text-right font-semibold tabular-nums',
                        t.type === 'income' ? 'text-positive' : 'text-foreground',
                      )}
                    >
                      <MovementAmount type={t.type} amount={t.amount} currency={t.currency} />
                    </TableCell>
                    <TableCell className="overflow-hidden text-muted-foreground">
                      {category ? (
                        <CategoryName category={category} />
                      ) : (
                        <CategoryPicker transaction={t} />
                      )}
                    </TableCell>
                    {!hideAccount && (
                      <TableCell className="truncate text-muted-foreground">
                        {[card?.name ?? account?.name].filter(Boolean).join(' · ')}
                      </TableCell>
                    )}
                    {showBalance && (
                      <TableCell className="text-right tabular-nums">
                        {t.balanceAfter != null ? (
                          <Money amount={t.balanceAfter} currency={t.currency} />
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                    )}
                    <TableCell className="pr-5 text-right">
                      <RowMenu
                        transaction={t}
                        day={day}
                        onDetails={() => setDetailId(t.id)}
                        onEdit={() => openDialog({ kind: 'transaction', transaction: t })}
                        accountName={(id) => accounts.find((a) => a.id === id)?.name ?? ''}
                      />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </Card>
      <TransactionDetailDialog
        transactionId={detailId}
        onOpenChange={(open) => !open && setDetailId(null)}
      />
      <ConfirmDialog
        open={confirmAllOpen}
        onOpenChange={setConfirmAllOpen}
        title={pendingIds.length === 1 ? '¿Confirmar el pendiente?' : '¿Confirmar los pendientes?'}
        description={`Se confirman ${pendingIds.length} ${pendingIds.length === 1 ? 'movimiento' : 'movimientos'} de esta lista. Desde ahí suman al saldo y a los totales.`}
        confirmLabel="Confirmar"
        onConfirm={() => confirmAll.mutateAsync(undefined)}
      />
    </>
  );
}

/** Nombre de una categoría con su ícono delante. */
function CategoryName({
  category,
}: {
  category: { icon: CategoryIconKey | null; emoji: string; name: string };
}) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <CategoryIcon category={category} className="size-3.5" />
      <span className="truncate">{category.name}</span>
    </span>
  );
}

const NOT_IN_STATS = 'No suma en estadísticas, ni en los totales salvo que filtres los excluidos';
const TRANSFER_LINK =
  'Transferencia entre cuentas propias: las dos patas están vinculadas y fuera de estadísticas';

/**
 * Marca de un movimiento como ícono con tooltip. Es enfocable por teclado y el aria-label dice lo mismo
 * que el tooltip, así que el significado no depende del mouse.
 */
function StatusMark({ icon: Icon, label }: { icon: typeof ChartOff; label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          role="img"
          tabIndex={0}
          aria-label={label}
          className="inline-flex size-5 shrink-0 items-center justify-center rounded-md text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
        >
          <Icon aria-hidden size={15} stroke={1.75} />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

function countsOutOfStats(t: Row) {
  return t.excludeFromStats || t.accountExcludedFromStats;
}

/** Fila sin categoría: un botón que abre el selector. Al elegir, asigna al instante. */
function CategoryPicker({ transaction: t }: { transaction: Row }) {
  const assign = useApiMutation(
    (categoryId: string | null) =>
      api(`/transactions/${t.id}`, { method: 'PATCH', body: { categoryId } }),
    [['transactions'], ['dashboard']],
    'Categoría asignada',
  );
  return (
    <CategoryCombobox onSelect={(id) => assign.mutate(id)}>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-muted-foreground"
        disabled={assign.isPending}
        aria-label={`Agregar categoría a ${t.description}`}
      >
        <Plus /> Agregar categoría
      </Button>
    </CategoryCombobox>
  );
}

/** Menú de opciones de una fila. */
function RowMenu({
  transaction: t,
  day,
  onDetails,
  onEdit,
  accountName,
}: {
  transaction: Row;
  day: string;
  onDetails: () => void;
  onEdit: () => void;
  accountName: (id: string) => string;
}) {
  const [confirm, setConfirm] = useState(false);
  const [linking, setLinking] = useState(false);
  const openDialog = useOpenDialog();
  const unlink = useApiMutation(
    () => api(`/transactions/${t.id}/transfer-link`, { method: 'DELETE' }),
    [['transactions'], ['balances'], ['dashboard']],
    'Vínculo quitado',
  );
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
      api<{ fetched: number }>('/currencies/exchange-rates/load', {
        method: 'POST',
        body: { casa: 'oficial', from: day, to: day },
      }),
    onSuccess: async (res) => {
      if (res.fetched > 0) toast.success(`Dólar del ${formatDate(day)} cargado`);
      else toast.error(`La API no tiene el dólar del ${formatDate(day)}`);
      await queryClient.invalidateQueries({ queryKey: ['transactions'] });
    },
    onError: (err) => toast.error((err as Error).message),
  });

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Opciones de ${t.description}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={onDetails}>
            <Eye /> Ver detalles
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={onEdit}>
            <Pencil /> Editar
          </DropdownMenuItem>
          {t.type === 'expense' && (
            <DropdownMenuItem
              onSelect={() =>
                openDialog({ kind: 'recurring-expense', draft: draftFromTransaction(t) })
              }
            >
              <RefreshCw /> Hacer recurrente
            </DropdownMenuItem>
          )}
          {missingRate && (
            <DropdownMenuItem disabled={loadRate.isPending} onSelect={() => loadRate.mutate()}>
              <Coins /> Cargar dólar del día
            </DropdownMenuItem>
          )}
          {t.transferLinkId ? (
            <DropdownMenuItem disabled={unlink.isPending} onSelect={() => unlink.mutate(undefined)}>
              Quitar vínculo de transferencia
            </DropdownMenuItem>
          ) : (
            !t.creditCardId && (
              <DropdownMenuItem onSelect={() => setLinking(true)}>
                <ArrowRight /> Relacionar con transferencia
              </DropdownMenuItem>
            )
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onSelect={() => setConfirm(true)}>
            <Trash2 /> Eliminar
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <LinkTransferDialog
        open={linking}
        onOpenChange={setLinking}
        transaction={t}
        accountName={accountName}
      />
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title="¿Borrar este movimiento?"
        description={`«${t.description}» se borra. Si tenía un plazo fijo o una regla asociada, eso no se deshace solo.`}
        onConfirm={() => remove.mutateAsync(undefined)}
      />
    </>
  );
}

/** Filas del alto real (52 px en celular, 44 en escritorio) y el lugar del encabezado de la tabla. */
function ListSkeleton() {
  return (
    <Card className="gap-0 overflow-hidden py-0" aria-busy="true" aria-label="Cargando movimientos">
      <div className="hidden h-10 md:block" />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} className="flex h-13 items-center gap-3 border-t px-4 md:h-11">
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
