import { LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { ArrowLeft, CreditCard, ListOrdered, Plus, Scale } from '@/components/icons';
import { useState } from 'react';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { MovementsPanel } from '@/features/transactions/movements-panel';
import { currentMonth, monthRange } from '@/lib/format';
import { accountsQuery, balancesQuery, cardsQuery, fixedDepositsQuery } from '@/lib/queries';
import { AccountMenu } from './account-menu';
import { CardRow } from './card-row';
import { PatrimonySparkline } from './patrimony-sparkline';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function AccountDetailPage() {
  const { accountId } = useParams({ from: '/app/accounts/$accountId' });
  const openDialog = useOpenDialog();
  const [month, setMonth] = useState(currentMonth);
  const { data: accounts, isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);

  const account = accounts?.find((a) => a.id === accountId);
  const balance = balances.find((b) => b.accountId === accountId)?.balance;
  const accountCards = cards.filter((c) => c.accountId === accountId);
  // Plazos vigentes o vencidos sin cobrar de esta cuenta: su valor hoy (capital más interés devengado).
  // Se suman en centavos para no arrastrar errores de punto flotante.
  const held = deposits.filter(
    (d) => d.accountId === accountId && d.status !== 'cobrado' && d.currency === account?.currency,
  );
  const heldCents = held.reduce((sum, d) => sum + Math.round(Number(d.value) * 100), 0);
  const principalCents = held.reduce((sum, d) => sum + Math.round(Number(d.principal) * 100), 0);
  const interestCents = held.reduce((sum, d) => sum + Math.round(Number(d.interest) * 100), 0);
  const totalWithDeposits =
    balance === undefined
      ? undefined
      : ((Math.round(Number(balance) * 100) + heldCents) / 100).toFixed(2);

  if (isPending) return <Skeleton className="h-32 rounded-xl" />;
  if (!account) {
    return (
      <EmptyState
        icon={<ListOrdered />}
        title="Esta cuenta no existe"
        description="Puede que la hayas borrado."
        action={
          <Button asChild variant="outline">
            <Link to="/accounts">Volver a Cuentas</Link>
          </Button>
        }
      />
    );
  }

  return (
    <>
      <PageTutorial tutorial="cuenta" />
      <Button asChild variant="ghost" size="sm" className="-ml-2 mb-4 text-muted-foreground">
        <Link to="/accounts">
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
              {account.alias && (
                <span className="truncate text-sm text-muted-foreground">{account.alias}</span>
              )}
              <span className="text-sm text-muted-foreground">
                {LABELS.currency[account.currency]}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              data-tutorial="account-new"
              onClick={() => openDialog({ kind: 'transaction', accountId })}
            >
              <Plus /> Movimiento
            </Button>
            <Button
              data-tutorial="account-level"
              variant="outline"
              onClick={() => openDialog({ kind: 'level-account', account })}
            >
              <Scale /> Nivelar
            </Button>
            <AccountMenu account={account} afterDelete="/accounts" />
          </div>
        </div>
        {/* Saldo a la izquierda; patrimonio mes a mes a la derecha. */}
        <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
          <div data-tutorial="account-balance" className="grid gap-1">
            <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
              Saldo disponible
            </span>
            {balance === undefined ? (
              <Skeleton className="h-11 w-48" />
            ) : (
              <Money
                amount={balance}
                currency={account.currency}
                className="text-5xl font-semibold tracking-tight"
              />
            )}
            {held.length > 0 && totalWithDeposits !== undefined && (
              <div className="mt-2 grid gap-0.5 border-t pt-3">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      className="w-fit cursor-help text-left text-sm text-muted-foreground underline decoration-dotted underline-offset-4"
                    >
                      Total con plazos fijos ·{' '}
                      {held.length === 1 ? '1 plazo vigente' : `${held.length} plazos vigentes`}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="grid gap-1.5 tabular-nums">
                    <span className="flex justify-between gap-6">
                      <span>Saldo disponible</span>
                      <Money amount={balance ?? '0'} currency={account.currency} />
                    </span>
                    <span className="flex justify-between gap-6">
                      <span>Capital en plazos fijos</span>
                      <Money
                        amount={(principalCents / 100).toFixed(2)}
                        currency={account.currency}
                      />
                    </span>
                    <span className="flex justify-between gap-6">
                      <span>Ganancia de los plazos</span>
                      <Money
                        amount={(interestCents / 100).toFixed(2)}
                        currency={account.currency}
                      />
                    </span>
                    <span className="mt-1 flex justify-between gap-6 border-t pt-1.5 font-medium">
                      <span>Total con plazos</span>
                      <Money amount={totalWithDeposits} currency={account.currency} />
                    </span>
                  </TooltipContent>
                </Tooltip>
                <Money
                  amount={totalWithDeposits}
                  currency={account.currency}
                  className="text-2xl font-medium tracking-tight"
                />
              </div>
            )}
          </div>
          <PatrimonySparkline />
        </div>
      </header>

      {/* Pestañas en su propia fila; totales y selector de mes comparten la fila de cada pestaña. */}
      <Tabs defaultValue="movimientos" className="gap-6 border-t pt-6">
        <TabsList data-tutorial="account-tabs">
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="tarjetas">Tarjetas ({accountCards.length})</TabsTrigger>
        </TabsList>

        {/* Sin tarjeta: lo que mueve el saldo de la cuenta, con el saldo corrido de cada día. */}
        <TabsContent value="movimientos" className="grid gap-6">
          <MovementsPanel
            currency={account.currency}
            withUsd={false}
            hideAccount
            toolbar={<MonthPicker value={month} onChange={setMonth} />}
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

        {/* Cada tarjeta es una réplica que lleva a su pantalla, donde están sus movimientos. */}
        <TabsContent value="tarjetas">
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
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {accountCards.map((card) => (
                <CardRow key={card.id} card={card} />
              ))}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </>
  );
}
