import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ArrowRight, ListOrdered, Plus, WalletCards } from 'lucide-react';
import { useState } from 'react';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { sessionQuery } from '@/features/auth/session';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { totalsByCurrency } from '@/features/transactions/summary';
import { TotalsStrip } from '@/features/transactions/totals-strip';
import { TransactionList } from '@/features/transactions/transaction-list';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, balancesQuery, transactionsQuery } from '@/lib/queries';

// shortcut: vista fija con lo esencial; se reemplaza por la grilla de cards configurable (paso 7).
export function DashboardPage() {
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const { data: session } = useQuery(sessionQuery);
  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: transactions = [], isPending } = useQuery(transactionsQuery(monthRange(month)));
  const pending = transactions.filter((t) => t.status === 'pending_review');

  if (!loadingAccounts && accounts.length === 0) {
    return (
      <>
        <PageHeader title={`Hola, ${session?.user.name.split(' ')[0] ?? ''}`} />
        <EmptyState
          icon={<WalletCards />}
          title="Empezá creando una cuenta"
          description="Con una cuenta ya podés cargar gastos e ingresos y ver acá tus totales del mes."
          action={
            <Button onClick={() => openDialog({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          }
        />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={`Hola, ${session?.user.name.split(' ')[0] ?? ''}`}
        actions={<MonthPicker value={month} onChange={setMonth} />}
      />

      <div className="grid gap-6">
        <TotalsStrip totals={totalsByCurrency(transactions)} />

        {pending.length > 0 && (
          <Card className="flex-row items-center gap-4 border-warning/40 bg-warning/5 px-5 py-4">
            <span className="grid size-10 place-items-center rounded-full bg-warning/15 text-lg font-semibold text-warning">
              {pending.length}
            </span>
            <span className="flex-1 text-sm">
              {pending.length === 1
                ? 'Hay 1 movimiento pendiente de revisar.'
                : `Hay ${pending.length} movimientos pendientes de revisar.`}
            </span>
            <Button variant="outline" size="sm" asChild>
              <Link to="/movimientos">Revisar</Link>
            </Button>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <section className="grid content-start gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold">Últimos movimientos</h2>
              <Button variant="ghost" size="sm" asChild>
                <Link to="/movimientos">
                  Ver todos <ArrowRight />
                </Link>
              </Button>
            </div>
            <TransactionList
              transactions={transactions}
              loading={isPending}
              limit={8}
              empty={
                <EmptyState
                  icon={<ListOrdered />}
                  title="Sin movimientos este mes"
                  description="Cargá tu primer gasto o ingreso del mes."
                  action={
                    <Button onClick={() => openDialog({ kind: 'transaction' })}>
                      <Plus /> Nuevo movimiento
                    </Button>
                  }
                />
              }
            />
          </section>

          <Card className="content-start self-start">
            <CardHeader>
              <CardTitle>Saldos</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {accounts.map((account) => {
                const balance = balances.find((b) => b.accountId === account.id)?.balance;
                return (
                  <Link
                    key={account.id}
                    to="/cuentas/$accountId"
                    params={{ accountId: account.id }}
                    className="-mx-2 flex items-center gap-3 rounded-lg px-2 py-1 hover:bg-muted/50"
                  >
                    <span aria-hidden className="grid size-9 place-items-center rounded-lg bg-muted text-lg">
                      {account.emoji}
                    </span>
                    <span className="flex-1 truncate text-sm font-medium">{account.name}</span>
                    {balance === undefined ? (
                      <Skeleton className="h-4 w-20" />
                    ) : (
                      <Money amount={balance} currency={account.currency} className="text-sm font-semibold" />
                    )}
                  </Link>
                );
              })}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
