import type { TransactionType } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { ListOrdered, Plus, Search } from '@/components/icons';
import { useState } from 'react';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState, PageHeader } from '@/components/page-header';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Toggle } from '@/components/ui/toggle';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, transactionsQuery } from '@/lib/queries';
import { MovementsPanel } from './movements-panel';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

/** Todos los movimientos sin tarjeta: los consumos con tarjeta viven en la pestaña de cada tarjeta. */
export function TransactionsPage() {
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [type, setType] = useState<TransactionType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);
  const [stats, setStats] = useState<'all' | 'counted' | 'excluded'>('all');

  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: pending } = useQuery(
    transactionsQuery({ ...monthRange(month), card: 'none', status: 'pending_review', limit: 1 }),
  );
  const pendingCount = pending?.total ?? 0;

  const term = search.trim();
  const filters = {
    ...monthRange(month),
    card: 'none' as const,
    accountId: accountId ?? undefined,
    type: type === 'all' ? undefined : type,
    status: onlyPending ? ('pending_review' as const) : undefined,
    stats: stats === 'all' ? undefined : stats,
    q: term || undefined,
  };
  const filtering = type !== 'all' || !!term || !!accountId || onlyPending || stats !== 'all';

  return (
    <>
      <PageTutorial tutorial="movimientos" />
      <PageHeader
        title="Movimientos"
        description="Todo lo que entra y sale de tus cuentas, mes a mes."
        actions={
          <Button
            data-tutorial="tx-new"
            onClick={() => openDialog({ kind: 'transaction' })}
            disabled={!accounts.length}
          >
            <Plus /> Nuevo movimiento
          </Button>
        }
      />

      <div data-tutorial="tx-list">
        <MovementsPanel
          currency="ARS"
          withUsd={false}
          toolbar={<MonthPicker value={month} onChange={setMonth} />}
          header={
            <div
              data-tutorial="tx-filters"
              className="flex flex-wrap items-center gap-2 border-b px-4 py-3"
            >
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  aria-label="Buscar por descripción"
                  placeholder="Buscar"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-44 pl-8"
                />
              </div>
              {pendingCount > 0 && (
                <Toggle
                  variant="outline"
                  size="lg"
                  pressed={onlyPending}
                  onPressedChange={setOnlyPending}
                  className="rounded-full border-dashed data-[state=on]:border-solid data-[state=on]:border-warning/50 data-[state=on]:bg-warning/10 data-[state=on]:text-warning"
                >
                  Pendientes ({pendingCount})
                </Toggle>
              )}
              <ToggleGroup
                type="single"
                variant="outline"
                size="lg"
                className="rounded-full"
                value={type}
                onValueChange={(v) => v && setType(v as TransactionType | 'all')}
                aria-label="Tipo"
              >
                <ToggleGroupItem value="all">Todos</ToggleGroupItem>
                <ToggleGroupItem value="expense">Gastos</ToggleGroupItem>
                <ToggleGroupItem value="income">Ingresos</ToggleGroupItem>
              </ToggleGroup>
              <ToggleGroup
                type="single"
                variant="outline"
                size="lg"
                className="rounded-full"
                value={stats}
                onValueChange={(v) => v && setStats(v as 'all' | 'counted' | 'excluded')}
                aria-label="Estadísticas"
              >
                <ToggleGroupItem value="all">Todos</ToggleGroupItem>
                <ToggleGroupItem value="counted">En estadísticas</ToggleGroupItem>
                <ToggleGroupItem value="excluded">Excluidos</ToggleGroupItem>
              </ToggleGroup>
              <div className="ml-auto w-48 [&_label]:sr-only">
                <SelectField
                  label="Cuenta"
                  value={accountId}
                  onChange={setAccountId}
                  emptyLabel="Todas las cuentas"
                  options={accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }))}
                />
              </div>
            </div>
          }
          filters={filters}
          empty={
            accounts.length === 0 ? (
              <EmptyState
                icon={<ListOrdered />}
                title="Primero creá una cuenta"
                description="Cada movimiento pertenece a una cuenta: tu caja de ahorro, una billetera virtual o el efectivo."
                action={
                  <Button onClick={() => openDialog({ kind: 'account' })}>Crear cuenta</Button>
                }
              />
            ) : (
              <EmptyState
                icon={<ListOrdered />}
                title={filtering ? 'Nada coincide con el filtro' : 'Sin movimientos este mes'}
                description={
                  filtering
                    ? 'Probá con otro texto, tipo, cuenta o estadísticas.'
                    : 'Cargá un gasto o un ingreso. Cuando conectes tu mail, los avisos del banco aparecen acá solos.'
                }
                action={
                  !filtering && (
                    <Button onClick={() => openDialog({ kind: 'transaction' })}>
                      <Plus /> Nuevo movimiento
                    </Button>
                  )
                }
              />
            )
          }
        />
      </div>
    </>
  );
}
