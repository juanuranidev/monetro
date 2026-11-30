import { LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft, CreditCard, ListOrdered, Plus, Scale } from 'lucide-react';
import { useState } from 'react';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { MovementsPanel } from '@/features/transactions/movements-panel';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, balancesQuery, cardsQuery } from '@/lib/queries';
import { AccountMenu } from './account-menu';
import { CardRow } from './card-row';

export function AccountDetailPage() {
  const { accountId } = useParams({ from: '/app/cuentas/$accountId' });
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const { data: accounts, isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);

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

      {/* Encabezado: identidad a la izquierda, saldo como dato principal, acciones agrupadas. */}
      {/* Jerarquía: identidad y acciones en la primera línea, saldo como dato principal debajo. */}
      <header className="mb-8 grid gap-6">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex min-w-0 items-center gap-4">
            <span
              aria-hidden
              className="grid size-12 shrink-0 place-items-center rounded-xl bg-muted text-2xl"
            >
              {account.emoji}
            </span>
            <div className="grid min-w-0 gap-0.5">
              <h1 className="truncate text-[26px] leading-tight font-semibold tracking-[-0.02em]">
                {account.name}
              </h1>
              <span className="text-sm text-muted-foreground">
                {LABELS.currency[account.currency]}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
              <Plus /> Movimiento
            </Button>
            <Button
              variant="outline"
              onClick={() => openDialog({ kind: 'level-account', account })}
            >
              <Scale /> Nivelar
            </Button>
            <AccountMenu account={account} afterDelete="/cuentas" />
          </div>
        </div>
        <div className="grid gap-1">
          <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            Saldo actual
          </span>
          {balance === undefined ? (
            <Skeleton className="h-11 w-48" />
          ) : (
            <Money
              animate="change"
              amount={balance}
              currency={account.currency}
              className="text-5xl font-semibold tracking-tight"
            />
          )}
        </div>
      </header>

      <Tabs defaultValue="movimientos" className="gap-6">
        {/* Segunda fila: pestañas a la izquierda, mes a la derecha. Separada del encabezado. */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-6">
          <TabsList className="h-9">
            <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
            <TabsTrigger value="tarjetas">Tarjetas ({accountCards.length})</TabsTrigger>
          </TabsList>
          <MonthPicker value={month} onChange={setMonth} />
        </div>

        {/* Sin tarjeta: lo que mueve el saldo de la cuenta, con el saldo corrido de cada día. */}
        <TabsContent value="movimientos" className="grid gap-6">
          <MovementsPanel
            filters={{ ...monthRange(month), accountId, card: 'none' }}
            empty={
              <EmptyState
                icon={<ListOrdered />}
                title="Sin movimientos este mes"
                description="Los gastos e ingresos de esta cuenta aparecen acá. Los consumos con tarjeta van en la pestaña Tarjetas."
                action={
                  <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
                    <Plus /> Nuevo movimiento
                  </Button>
                }
              />
            }
          />
        </TabsContent>

        <TabsContent value="tarjetas" className="grid gap-6">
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
            <>
              <Card>
                <CardContent className="grid gap-4">
                  {accountCards.map((card) => (
                    <CardRow key={card.id} card={card} />
                  ))}
                </CardContent>
              </Card>
              <MovementsPanel
                filters={{ ...monthRange(month), accountId, card: 'some' }}
                empty={
                  <EmptyState
                    icon={<CreditCard />}
                    title="Sin consumos con tarjeta este mes"
                    description="Se pagan con el resumen de la tarjeta: no mueven el saldo de la cuenta hasta entonces."
                  />
                }
              />
            </>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
