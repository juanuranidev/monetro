import { type Currency, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from '@tanstack/react-router';
import { AccountAvatar } from '@/components/account-avatar';
import { ArrowLeft, CreditCard, Info, ListOrdered, Plus, Upload } from '@/components/icons';
import { useState } from 'react';
import { Money } from '@/components/money';
import { MonthPicker } from '@/components/month-picker';
import { EmptyState } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import {
  hasFilters,
  MovementFiltersBar,
  toQueryFilters,
  useStoredFilters,
} from '@/features/transactions/movement-filters';
import { MovementsPanel } from '@/features/transactions/movements-panel';
import { currentMonth, monthRange } from '@/lib/format';
import {
  accountsQuery,
  balancesQuery,
  banksQuery,
  cardsQuery,
  fixedDepositsQuery,
  settingsQuery,
} from '@/lib/queries';
import { AccountMenu } from './account-menu';
import { AccountMovementsImportDialog } from './account-movements-import-dialog';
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
  const { data: settings } = useQuery(settingsQuery);
  const { data: banks = [] } = useQuery(banksQuery);
  const [importingMovements, setImportingMovements] = useState(false);

  const account = accounts?.find((a) => a.id === accountId);
  const isSantander = banks.find((b) => b.id === account?.bankId)?.slug === 'santander';
  const balance = balances.find((b) => b.accountId === accountId)?.balance;
  const accountCards = cards.filter((c) => c.accountId === accountId);
  // Plazos vigentes o vencidos sin cobrar del banco de esta cuenta, en su moneda: su valor hoy (con o
  // sin el interés devengado, según la preferencia). Son referencia: cada plazo ya cuenta una vez en el total general.
  // Se suman en centavos para no arrastrar errores de punto flotante.
  const held = deposits.filter(
    (d) =>
      !!account?.bankId &&
      d.bankId === account.bankId &&
      d.status !== 'cobrado' &&
      d.currency === account.currency,
  );
  const heldCents = held.reduce((sum, d) => sum + Math.round(Number(d.value) * 100), 0);
  const principalCents = held.reduce((sum, d) => sum + Math.round(Number(d.principal) * 100), 0);
  const interestCents = held.reduce((sum, d) => sum + Math.round(Number(d.interest) * 100), 0);
  const heldTotal = (heldCents / 100).toFixed(2);
  const availableCents = Math.round(Number(balance ?? 0) * 100);
  const heldShare =
    availableCents + heldCents > 0
      ? Math.min(100, Math.max(0, (heldCents / (availableCents + heldCents)) * 100))
      : 0;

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
            <AccountAvatar account={account} className="size-12 text-2xl" logoClassName="size-8" />
            <div className="grid min-w-0 gap-0.5">
              <h1 className="truncate text-title">{account.name}</h1>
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
            {isSantander && (
              <Button variant="outline" onClick={() => setImportingMovements(true)}>
                <Upload /> Importar
              </Button>
            )}
            <AccountMenu account={account} afterDelete="/accounts" tutorialId="account-level" />
          </div>
        </div>
        {/* Saldo como dato principal, desglose compacto y el capital de la cuenta mes a mes. Sin card: va directo sobre la página. */}
        <div className="grid gap-6 py-2 md:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] md:items-end md:gap-10">
          <div data-tutorial="account-balance" className="grid min-w-0 gap-5">
            <div className="grid gap-1">
              <span className="text-xs font-medium text-muted-foreground">
                {held.length > 0 ? 'Saldo total' : 'Saldo'}
              </span>
              {balance === undefined ? (
                <Skeleton className="h-12 w-56" />
              ) : (
                <Money
                  amount={(Math.round(Number(balance) * 100) + heldCents) / 100}
                  currency={account.currency}
                  className="text-5xl font-semibold tracking-tight"
                />
              )}
            </div>
            {held.length > 0 && balance !== undefined && (
              <div data-tutorial="account-total" className="grid gap-3">
                {availableCents + heldCents > 0 && (
                  <div
                    role="img"
                    aria-label={`${Math.round(heldShare)}% del saldo total está en plazos fijos`}
                    className="flex h-1.5 overflow-hidden rounded-full bg-border"
                  >
                    <span className="bg-foreground/30" style={{ width: `${100 - heldShare}%` }} />
                    <span className="bg-primary" style={{ width: `${heldShare}%` }} />
                  </div>
                )}
                <dl className="grid gap-x-10 gap-y-2.5 text-sm sm:grid-cols-2">
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <span aria-hidden className="size-2 rounded-full bg-foreground/30" />
                      Disponible
                    </dt>
                    <dd>
                      <Money amount={balance} currency={account.currency} className="font-medium" />
                    </dd>
                  </div>
                  <div className="flex items-center justify-between gap-3">
                    <dt className="flex items-center gap-2 text-muted-foreground">
                      <span aria-hidden className="size-2 rounded-full bg-primary" />
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <button
                            type="button"
                            className="flex cursor-help items-center gap-1.5 text-left"
                          >
                            Plazos fijos · {held.length}
                            <Info className="size-3.5 text-muted-foreground/70" />
                          </button>
                        </TooltipTrigger>
                        <TooltipContent className="grid gap-1.5 tabular-nums">
                          <span className="text-muted-foreground">
                            Plazos vigentes de {held[0]?.bankName ?? 'este banco'}, valuados hoy
                          </span>
                          <span className="flex justify-between gap-6">
                            <span>Capital colocado</span>
                            <Money
                              amount={(principalCents / 100).toFixed(2)}
                              currency={account.currency}
                            />
                          </span>
                          <span className="flex justify-between gap-6">
                            <span>
                              Ganancia acumulada
                              {settings?.includeAccruedInterest === false && ' (no suma)'}
                            </span>
                            <Money
                              amount={(interestCents / 100).toFixed(2)}
                              currency={account.currency}
                            />
                          </span>
                        </TooltipContent>
                      </Tooltip>
                    </dt>
                    <dd>
                      <Money
                        amount={heldTotal}
                        currency={account.currency}
                        className="font-medium"
                      />
                    </dd>
                  </div>
                </dl>
              </div>
            )}
          </div>
          <div className="grid min-w-0 gap-2">
            <span className="text-xs font-medium text-muted-foreground">
              Capital de la cuenta · {new Date().getFullYear()}
            </span>
            <PatrimonySparkline accountId={accountId} currency={account.currency} />
          </div>
        </div>
      </header>

      {/* Pestañas en su propia fila; totales y selector de mes comparten la fila de cada pestaña. */}
      <Tabs defaultValue="movimientos" className="gap-6 border-t pt-6">
        <TabsList data-tutorial="account-tabs">
          <TabsTrigger value="movimientos">Movimientos</TabsTrigger>
          <TabsTrigger value="tarjetas">Tarjetas ({accountCards.length})</TabsTrigger>
        </TabsList>

        {/* Sin tarjeta: lo que mueve el saldo de la cuenta, con el saldo corrido de cada día. */}
        <TabsContent value="movimientos" className="grid grid-cols-[minmax(0,1fr)] gap-6">
          <AccountMovements
            key={accountId}
            accountId={accountId}
            currency={account.currency}
            month={month}
            onMonthChange={setMonth}
          />
        </TabsContent>

        {/* Cada tarjeta es una réplica que lleva a su pantalla, donde están sus movimientos. */}
        <TabsContent value="tarjetas">
          {accountCards.length === 0 ? (
            <EmptyState
              icon={<CreditCard />}
              title="Esta cuenta no tiene tarjetas"
              description="Agregá las tarjetas que se pagan desde esta cuenta."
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
      {isSantander && (
        <AccountMovementsImportDialog
          open={importingMovements}
          onOpenChange={setImportingMovements}
          accountId={accountId}
        />
      )}
    </>
  );
}

/** Movimientos de la cuenta con sus filtros, que se recuerdan por cuenta. */
function AccountMovements({
  accountId,
  currency,
  month,
  onMonthChange,
}: {
  accountId: string;
  currency: Currency;
  month: string;
  onMonthChange: (month: string) => void;
}) {
  const openDialog = useOpenDialog();
  const [filters, setFilters] = useStoredFilters(`monetro:account-filters:${accountId}`);
  const filtering = hasFilters(filters);

  return (
    <MovementsPanel
      currency={currency}
      withUsd={false}
      hideAccount
      toolbar={<MonthPicker value={month} onChange={onMonthChange} />}
      filterBar={<MovementFiltersBar filters={filters} onChange={setFilters} />}
      filters={{
        ...toQueryFilters(filters),
        ...monthRange(month),
        accountId,
        card: 'none',
      }}
      empty={
        filtering ? (
          <EmptyState
            icon={<ListOrdered />}
            title="Nada coincide con el filtro"
            description="Probá con otro mes o quitá algún filtro."
            action={
              <Button variant="outline" onClick={() => setFilters({})}>
                Limpiar filtros
              </Button>
            }
          />
        ) : (
          <EmptyState
            icon={<ListOrdered />}
            title="Sin movimientos este mes"
            description="Los gastos e ingresos de esta cuenta aparecen acá."
            action={
              <Button onClick={() => openDialog({ kind: 'transaction', accountId })}>
                <Plus /> Nuevo movimiento
              </Button>
            }
          />
        )
      }
    />
  );
}
