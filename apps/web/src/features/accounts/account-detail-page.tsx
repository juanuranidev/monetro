import { LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft, CreditCard, ListOrdered, Plus } from 'lucide-react';
import { useState } from 'react';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { totalsByCurrency } from '@/features/transactions/summary';
import { TotalsStrip } from '@/features/transactions/totals-strip';
import { TransactionList } from '@/features/transactions/transaction-list';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, balancesQuery, cardsQuery, transactionsQuery } from '@/lib/queries';
import { AccountMenu } from './account-menu';
import { CardRow } from './card-row';

export function AccountDetailPage() {
  const { accountId } = useParams({ from: '/app/cuentas/$accountId' });
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const { data: accounts, isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: transactions = [], isPending: loadingTx } = useQuery(
    transactionsQuery({ ...monthRange(month), accountId }),
  );

  const account = accounts?.find((a) => a.id === accountId);
  const balance = balances.find((b) => b.accountId === accountId)?.balance;
  const accountCards = cards.filter((c) => c.accountId === accountId);

  if (isPending) return <Skeleton className="h-32 rounded-xl" />;
  if (!account) {
    return (
      <EmptyState
        icon={<ListOrdered />}
        title="Esta cuenta no existe"
        description="Puede que la hayas borrado."
        action={
          <Button asChild variant="outline">
            <Link to="/cuentas">Volver a Cuentas</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link to="/cuentas">
          <ArrowLeft /> Cuentas
        </Link>
      </Button>

      <div className="mb-8 flex flex-wrap items-center gap-4">
        <span aria-hidden className="grid size-16 place-items-center rounded-2xl bg-muted text-4xl">
          {account.emoji}
        </span>
        <div className="grid flex-1 gap-1">
          <h1 className="text-2xl font-semibold tracking-tight">{account.name}</h1>
          <span className="text-sm text-muted-foreground">{LABELS.currency[account.currency]}</span>
        </div>
        <div className="grid justify-items-end gap-1">
          <span className="text-sm text-muted-foreground">Saldo</span>
          {balance === undefined ? (
            <Skeleton className="h-9 w-40" />
          ) : (
            <Money
              amount={balance}
              currency={account.currency}
              className="text-3xl font-semibold"
            />
          )}
        </div>
        <div className="flex gap-2">
          <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
            <Plus /> Movimiento
          </Button>
          <AccountMenu account={account} afterDelete="/cuentas" />
        </div>
      </div>

      <Tabs defaultValue="movimientos">
        <TabsList>
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="tarjetas">Tarjetas ({accountCards.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="movimientos" className="mt-4 grid gap-6">
          <MonthPicker value={month} onChange={setMonth} />
          <TotalsStrip totals={totalsByCurrency(transactions)} />
          <TransactionList
            transactions={transactions}
            loading={loadingTx}
            empty={
              <EmptyState
                icon={<ListOrdered />}
                title="Sin movimientos este mes"
                description="Los gastos, ingresos y consumos con tarjeta de esta cuenta aparecen acá."
                action={
                  <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
                    <Plus /> Nuevo movimiento
                  </Button>
                }
              />
            }
          />
        </TabsContent>

        <TabsContent value="tarjetas" className="mt-4">
          {accountCards.length === 0 ? (
            <EmptyState
              icon={<CreditCard />}
              title="Esta cuenta no tiene tarjetas"
              description="Agregá las tarjetas de crédito que se pagan desde esta cuenta para registrar sus consumos."
              action={
                <Button onClick={() => openDialog({ kind: 'card', accountId })}>
                  <Plus /> Agregar tarjeta
                </Button>
              }
            />
          ) : (
            <Card>
              <CardContent className="grid gap-4">
                {accountCards.map((card) => (
                  <CardRow key={card.id} card={card} />
                ))}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
