import type { TransactionType } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { ListOrdered, Plus, Search } from 'lucide-react';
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
import { accountsQuery, categoriesQuery, transactionsQuery } from '@/lib/queries';
import { totalsByCurrency } from './summary';
import { TotalsStrip } from './totals-strip';
import { TransactionList } from './transaction-list';

export function TransactionsPage() {
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [type, setType] = useState<TransactionType | 'all'>('all');
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);

  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: transactions = [], isPending } = useQuery(
    transactionsQuery({ ...monthRange(month), accountId: accountId ?? undefined }),
  );

  const term = search.trim().toLowerCase();
  const filtered = transactions.filter(
    (t) =>
      (type === 'all' || t.type === type) &&
      (!onlyPending || t.status === 'pending_review') &&
      (!term ||
        t.description.toLowerCase().includes(term) ||
        categories
          .find((c) => c.id === t.categoryId)
          ?.name.toLowerCase()
          .includes(term)),
  );
  const filtering = type !== 'all' || !!term || !!accountId || onlyPending;
  const pendingCount = transactions.filter((t) => t.status === 'pending_review').length;

  return (
    <>
      <PageHeader
        title="Movimientos"
        description="Todo lo que entra y sale de tus cuentas, mes a mes."
        actions={
          <Button onClick={() => openDialog({ kind: 'transaction' })} disabled={!accounts.length}>
            <Plus /> Nuevo movimiento
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <MonthPicker value={month} onChange={setMonth} />
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              aria-label="Buscar por descripción o categoría"
              placeholder="Buscar"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-44 pl-8"
            />
          </div>
          {pendingCount > 0 && (
            <Toggle
              variant="outline"
              pressed={onlyPending}
              onPressedChange={setOnlyPending}
              className="data-[state=on]:border-warning/50 data-[state=on]:bg-warning/10 data-[state=on]:text-warning"
            >
              Pendientes ({pendingCount})
            </Toggle>
          )}
          <ToggleGroup
            type="single"
            variant="outline"
            value={type}
            onValueChange={(v) => v && setType(v as TransactionType | 'all')}
            aria-label="Tipo"
          >
            <ToggleGroupItem value="all">Todos</ToggleGroupItem>
            <ToggleGroupItem value="expense">Gastos</ToggleGroupItem>
            <ToggleGroupItem value="income">Ingresos</ToggleGroupItem>
          </ToggleGroup>
          <div className="w-48 [&_label]:sr-only">
            <SelectField
              label="Cuenta"
              value={accountId}
              onChange={setAccountId}
              emptyLabel="Todas las cuentas"
              options={accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }))}
            />
          </div>
        </div>
      </div>

      <div className="grid gap-6">
        <TotalsStrip totals={totalsByCurrency(filtered)} />
        <TransactionList
          transactions={filtered}
          loading={isPending}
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
                    ? 'Probá con otro texto, tipo o cuenta.'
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
