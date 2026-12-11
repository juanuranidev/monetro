import { useQuery } from '@tanstack/react-query';
import { ListOrdered, Plus } from '@/components/icons';
import { useState } from 'react';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, transactionsQuery } from '@/lib/queries';
import {
  hasFilters,
  MovementFiltersBar,
  toQueryFilters,
  useStoredFilters,
} from './movement-filters';
import { MovementsPanel } from './movements-panel';
import { TransferSuggestionsBanner } from './transfer-suggestions';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

/** Todos los movimientos sin tarjeta: los consumos con tarjeta viven en la pestaña de cada tarjeta. */
export function TransactionsPage() {
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const [filters, setFilters] = useStoredFilters('monetro:movement-filters');

  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: pending } = useQuery(
    transactionsQuery({ ...monthRange(month), card: 'none', status: 'pending_review', limit: 1 }),
  );
  const pendingCount = pending?.total ?? 0;

  const filtering = hasFilters(filters);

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

      <TransferSuggestionsBanner />

      <div data-tutorial="tx-list">
        <MovementsPanel
          currency="ARS"
          withUsd={false}
          toolbar={<MonthPicker value={month} onChange={setMonth} />}
          // Con una cuenta elegida, Saldo ocupa el lugar de Cuenta (misma medida): nada se corre.
          hideAccount={!!filters.accountId}
          filterBar={
            <div data-tutorial="tx-filters">
              <MovementFiltersBar
                filters={filters}
                onChange={setFilters}
                accounts={accounts}
                pendingCount={pendingCount}
              />
            </div>
          }
          filters={{ ...toQueryFilters(filters), ...monthRange(month), card: 'none' }}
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
                    ? 'Probá con otro mes o quitá algún filtro.'
                    : 'Cargá un gasto o un ingreso. Cuando conectes tu mail, los avisos del banco aparecen acá solos.'
                }
                action={
                  filtering ? (
                    <Button variant="outline" onClick={() => setFilters({})}>
                      Limpiar filtros
                    </Button>
                  ) : (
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
