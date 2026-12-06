import { TruncatedText } from '@/components/truncated-text';
import { useState } from 'react';
import { CURRENCIES, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Info, Plus, WalletCards } from '@/components/icons';
import { Money } from '@/components/money';
import { AccountAvatar } from '@/components/account-avatar';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatMoney } from '@/lib/format';
import { useLastCount } from '@/lib/last-count';
import { cn } from '@/lib/utils';
import {
  accountsQuery,
  balancesQuery,
  cardsQuery,
  dollarRateQuery,
  fixedDepositsQuery,
} from '@/lib/queries';
import { AccountImportDialog } from './account-import-dialog';
import { AccountMenu } from './account-menu';
import { CardRow } from './card-row';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function AccountsPage() {
  const openDialog = useOpenDialog();
  const [importing, setImporting] = useState(false);
  const { data: accounts = [], isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: dollar } = useQuery(dollarRateQuery);
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const balanceOf = (id: string) => balances.find((b) => b.accountId === id)?.balance;

  // Totales para mostrar: todo en pesos (las cuentas en dólares se convierten con la cotización del
  // día) y ese mismo total dividido por el dólar venta del día. Las cuentas excluidas no suman.
  const sumOf = (currency: (typeof CURRENCIES)[number]) =>
    accounts
      .filter((a) => a.currency === currency && !a.excludeFromStats)
      .reduce((sum, a) => sum + Number(balanceOf(a.id) ?? 0), 0);
  const rate = dollar?.sell ? Number(dollar.sell) : null;
  const pesosTotal = sumOf('ARS') + (rate ? sumOf('USD') * rate : 0);
  const dollarsTotal = rate ? pesosTotal / rate : null;
  const hasAccounts = accounts.length > 0;
  const skeletonCount = useLastCount('monetro.accounts.count', isPending, accounts.length);

  // Plazos fijos vigentes y vencidos sin cobrar, de cuentas no excluidas, en pesos (los de dólares
  // se convierten con la misma cotización). Cada plazo suma una sola vez.
  const accountOf = new Map(accounts.map((a) => [a.id, a]));
  const openDeposits = deposits.filter(
    (d) => d.status !== 'cobrado' && !accountOf.get(d.accountId)?.excludeFromStats,
  );
  const depositsInPesos = openDeposits
    .filter((d) => d.currency === 'ARS' || rate !== null)
    .reduce((sum, d) => sum + Number(d.value) * (d.currency === 'USD' ? (rate ?? 0) : 1), 0);
  const depositsWithoutRate = openDeposits.filter((d) => d.currency === 'USD').length;
  const investmentsTotal = pesosTotal + depositsInPesos;
  const investmentsDollars = rate ? investmentsTotal / rate : null;

  return (
    <>
      <PageTutorial tutorial="cuentas" />
      <PageHeader
        title="Cuentas"
        description="Tus cuentas, billeteras y tarjetas, con el saldo de cada una."
        actions={
          <>
            <Button variant="outline" onClick={() => setImporting(true)}>
              Importar cuenta
            </Button>
            <Button data-tutorial="accounts-new" onClick={() => openDialog({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          </>
        }
      />

      <AccountImportDialog open={importing} onOpenChange={setImporting} />

      {(hasAccounts || isPending) && (
        <div
          data-tutorial="accounts-totals"
          className="mb-8 grid divide-y overflow-hidden rounded-xl bg-muted/30 ring-1 ring-border md:grid-cols-2 md:divide-x md:divide-y-0"
        >
          <TotalGroup title="En pesos" code="ARS">
            <TotalStat
              loading={isPending}
              label="Disponible"
              tip="La suma de tus cuentas en pesos. Las cuentas en dólares se convierten a pesos con la cotización del día."
              value={<Money amount={pesosTotal} currency="ARS" />}
              detail="Suma de todas tus cuentas"
            />
            <TotalStat
              loading={isPending}
              label="Total con plazos fijos"
              tip="Tu disponible más lo que valen hoy todos tus plazos fijos vigentes y vencidos sin cobrar. Cada plazo cuenta una sola vez, aunque esté cargado en una cuenta."
              value={<Money amount={investmentsTotal} currency="ARS" />}
              detail={
                depositsWithoutRate > 0 && !rate
                  ? 'Sin cotización no suman los plazos en dólares'
                  : `Incluye ${formatMoney(depositsInPesos.toFixed(2), 'ARS')} en plazos fijos`
              }
              strong
            />
          </TotalGroup>
          <TotalGroup title="En dólares" code="USD">
            <TotalStat
              loading={isPending}
              label="Disponible"
              tip="Tu disponible en pesos dividido por el dólar venta del día (Ámbito). Usa la cotización de hoy, no la de cada fecha."
              value={
                dollarsTotal === null ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <Money amount={dollarsTotal} currency="USD" />
                )
              }
              detail={
                rate
                  ? `Dólar venta de hoy: ${formatMoney(dollar?.sell ?? '0', 'ARS')}`
                  : 'Falta la cotización para calcularlo'
              }
            />
            <TotalStat
              loading={isPending}
              label="Total con plazos fijos"
              tip="Tu total con plazos fijos en pesos dividido por el dólar venta del día (Ámbito)."
              value={
                investmentsDollars === null ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <Money amount={investmentsDollars} currency="USD" />
                )
              }
              detail={rate ? 'Al dólar venta de hoy' : 'Falta la cotización para calcularlo'}
              strong
            />
          </TotalGroup>
        </div>
      )}

      {isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* 122 px: alto de una card de cuenta sin tarjetas. */}
          {Array.from({ length: skeletonCount }, (_, i) => (
            <Skeleton key={i} className="h-[122px] rounded-xl" />
          ))}
        </div>
      ) : accounts.length === 0 ? (
        <EmptyState
          icon={<WalletCards />}
          title="Creá tu primera cuenta"
          description="Cada movimiento pertenece a una cuenta: tu caja de ahorro, una billetera virtual o el efectivo."
          action={
            <Button onClick={() => openDialog({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          }
        />
      ) : (
        <div data-tutorial="accounts-list" className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {accounts.map((account) => {
            const balance = balanceOf(account.id);
            const accountCards = cards.filter((c) => c.accountId === account.id);
            return (
              <Card key={account.id} className="relative gap-4 transition-colors hover:bg-muted/30">
                <CardContent className="grid gap-4">
                  <div className="flex items-start gap-3">
                    <AccountAvatar
                      account={account}
                      className="size-11 text-2xl"
                      logoClassName="size-7"
                    />
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      {/* El enlace cubre toda la card; lo de encima (tarjetas, menú) se clickea aparte. */}
                      <Link
                        to="/accounts/$accountId"
                        params={{ accountId: account.id }}
                        className="truncate font-medium after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {account.name}
                      </Link>
                      {account.alias && (
                        <TruncatedText className="text-sm text-muted-foreground">
                          {account.alias}
                        </TruncatedText>
                      )}
                      <span className="flex items-center gap-2 text-xs text-muted-foreground">
                        {LABELS.currency[account.currency]}
                        {account.excludeFromStats && (
                          <Badge variant="secondary">Fuera de estadísticas</Badge>
                        )}
                      </span>
                    </div>
                    <div className="relative z-10">
                      <AccountMenu account={account} />
                    </div>
                  </div>
                  {balance === undefined ? (
                    <Skeleton className="h-8 w-36" />
                  ) : (
                    <Money
                      amount={balance}
                      currency={account.currency}
                      className="text-2xl font-semibold"
                    />
                  )}
                  {accountCards.length > 0 && (
                    <div className="flex flex-wrap gap-3 border-t pt-4">
                      {accountCards.map((card) => (
                        <CardRow key={card.id} card={card} mini />
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}

/** Grupo de totales de una moneda: un panel plano con rótulo, distinto de las cards de cada cuenta. */
function TotalGroup({
  title,
  code,
  children,
}: {
  title: string;
  code: string;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="grid gap-4 px-5 py-4">
      <h2 className="flex items-center gap-2 text-xs font-semibold text-foreground">
        {title}
        <span className="rounded-md bg-background px-1.5 py-0.5 text-xs font-medium tracking-normal ring-1 ring-border">
          {code}
        </span>
      </h2>
      <div className="grid gap-5 sm:grid-cols-2 sm:gap-0 sm:divide-x">{children}</div>
    </section>
  );
}

/** Un total: etiqueta con explicación en tooltip, monto y una línea de detalle. */
function TotalStat({
  label,
  tip,
  value,
  detail,
  strong = false,
  loading = false,
}: {
  label: string;
  tip: string;
  value: React.ReactNode;
  detail: string;
  strong?: boolean;
  /** Mientras llegan las cuentas: monto y detalle en skeleton del mismo alto, para que el panel no cambie de tamaño. */
  loading?: boolean;
}) {
  return (
    <div className="grid content-start gap-1 sm:px-5 sm:first:pl-0 sm:last:pr-0">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        {label}
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Qué es ${label.toLowerCase()}`}
              className="text-muted-foreground/70 hover:text-foreground"
            >
              <Info className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">{tip}</TooltipContent>
        </Tooltip>
      </div>
      <div
        className={cn(
          'font-semibold tracking-tight tabular-nums',
          strong ? 'text-2xl text-foreground' : 'text-xl text-foreground',
        )}
      >
        {loading ? <Skeleton className={cn('w-40', strong ? 'h-8' : 'h-7')} /> : value}
      </div>
      {loading ? (
        <Skeleton className="h-4 w-32" />
      ) : (
        <span className="text-xs text-muted-foreground">{detail}</span>
      )}
    </div>
  );
}
