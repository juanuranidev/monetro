import { useState } from 'react';
import { CURRENCIES, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Info, Plus, WalletCards } from '@/components/icons';
import { Money } from '@/components/money';
import { BankLogo } from '@/components/bank-logo';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatMoney } from '@/lib/format';
import { useLastCount } from '@/lib/last-count';
import {
  accountsQuery,
  balancesQuery,
  cardsQuery,
  dollarRateQuery,
  fixedDepositsQuery,
  banksQuery,
  settingsQuery,
} from '@/lib/queries';
import { AccountImportDialog } from './account-import-dialog';
import { AccountMenu } from './account-menu';
import { AccountCard } from './account-card';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function AccountsPage() {
  const openDialog = useOpenDialog();
  const [importing, setImporting] = useState(false);
  const { data: accounts = [], isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const { data: dollar } = useQuery(dollarRateQuery);
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const { data: settings } = useQuery(settingsQuery);
  const { data: banks = [] } = useQuery(banksQuery);
  const balanceOf = (id: string) => balances.find((b) => b.accountId === id)?.balance;

  // Totales por moneda, sin convertir. Las cuentas excluidas no suman, y cada plazo fijo suma una
  // sola vez en su moneda. Una moneda aparece si hay alguna cuenta en ella.
  const rate = dollar?.sell ? Number(dollar.sell) : null;
  const accountOf = new Map(accounts.map((a) => [a.id, a]));
  const openDeposits = deposits.filter(
    (d) => d.status !== 'cobrado' && !accountOf.get(d.accountId)?.excludeFromStats,
  );
  const totals = CURRENCIES.filter((c) => accounts.some((a) => a.currency === c)).map(
    (currency) => {
      const available = accounts
        .filter((a) => a.currency === currency && !a.excludeFromStats)
        .reduce((sum, a) => sum + Number(balanceOf(a.id) ?? 0), 0);
      const invested = openDeposits
        .filter((d) => d.currency === currency)
        .reduce((sum, d) => sum + Number(d.value), 0);
      return { currency, available, invested };
    },
  );
  // Equivalente en dólares (la única moneda que se ofrece hoy): todo a la cotización de hoy.
  const toUsd = (field: 'available' | 'invested') =>
    rate === null
      ? null
      : totals.reduce((sum, t) => sum + (t.currency === 'USD' ? t[field] : t[field] / rate), 0);
  const equivalentAvailable = toUsd('available');
  const equivalentTotal =
    equivalentAvailable === null ? null : equivalentAvailable + (toUsd('invested') ?? 0);
  const showEquivalent = settings?.equivalentCurrency === 'USD' && totals.length > 0;
  const hasAccounts = accounts.length > 0;
  const skeletonCount = useLastCount('monetro.accounts.count', isPending, accounts.length);

  // Cuentas agrupadas por banco, en el orden de la lista. Las que no tienen banco van al final en "Otras".
  const bankOf = new Map(banks.map((b) => [b.id, b]));
  const byBank = new Map<string, typeof accounts>();
  for (const a of accounts) {
    const key = a.bankId && bankOf.has(a.bankId) ? a.bankId : '';
    byBank.set(key, [...(byBank.get(key) ?? []), a]);
  }
  const groups = [...byBank]
    .sort(([a], [b]) => (a === '' ? 1 : 0) - (b === '' ? 1 : 0))
    .map(([key, list]) => {
      const bank = key ? bankOf.get(key)! : null;
      return {
        key: key || 'otras',
        bank,
        name: bank?.name ?? 'Otras cuentas',
        accounts: list,
        subtotals: CURRENCIES.flatMap((currency) => {
          const same = list.filter((a) => a.currency === currency);
          if (same.length === 0) return [];
          return [{ currency, amount: same.reduce((s, a) => s + Number(balanceOf(a.id) ?? 0), 0) }];
        }),
      };
    });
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
          className="mb-8 overflow-hidden rounded-xl bg-card ring-1 ring-border"
        >
          <div
            className="grid divide-y divide-border md:divide-x md:divide-y-0 md:[grid-template-columns:repeat(var(--n),minmax(0,1fr))]"
            style={{ '--n': isPending ? 1 : totals.length } as React.CSSProperties}
          >
            {isPending ? (
              <TotalColumn loading name="Pesos" code="ARS" />
            ) : (
              totals.map((t) => (
                <TotalColumn
                  key={t.currency}
                  name={LABELS.currency[t.currency]}
                  code={t.currency}
                  currency={t.currency}
                  available={t.available}
                  withInvestments={t.available + t.invested}
                  invested={t.invested}
                />
              ))
            )}
          </div>
          {showEquivalent && !isPending && (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-dashed border-primary/40 bg-primary/10 px-5 py-2.5">
              <span className="flex items-center gap-1.5 text-sm font-medium text-primary">
                ≈ Todo en dólares
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      aria-label="Cómo se calcula el equivalente"
                      className="text-primary/70 hover:text-primary"
                    >
                      <Info className="size-3.5" />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-64">
                    Todo convertido a dólares con el dólar venta de hoy
                    {rate ? ` (${formatMoney(dollar?.sell ?? '0', 'ARS')})` : ''}. Es indicativo:
                    usa la cotización de hoy, no la de cada fecha.
                  </TooltipContent>
                </Tooltip>
              </span>
              <span className="flex items-baseline gap-3 tabular-nums">
                {equivalentTotal === null ? (
                  <span className="text-muted-foreground">—</span>
                ) : (
                  <Money
                    amount={equivalentTotal}
                    currency="USD"
                    className="text-base font-semibold text-primary"
                  />
                )}
                {equivalentAvailable !== null && (
                  <span className="flex items-baseline gap-1 text-xs text-muted-foreground">
                    Disp.
                    <Money amount={equivalentAvailable} currency="USD" className="text-xs" />
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
      )}

      {isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {/* 247 px: alto de una card de cuenta sin tarjetas. */}
          {Array.from({ length: skeletonCount }, (_, i) => (
            <Skeleton key={i} className="h-[247px] rounded-xl" />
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
        <div data-tutorial="accounts-list" className="grid gap-8">
          {groups.map((group) => (
            <section key={group.key} aria-label={group.name} className="grid gap-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  {group.bank ? (
                    <BankLogo slug={group.bank.slug} name={group.bank.name} className="size-5" />
                  ) : null}
                  {group.name}
                </h2>
                <div className="flex items-center gap-3">
                  <span className="text-xs text-muted-foreground tabular-nums">
                    {group.subtotals
                      .map((s) => formatMoney(s.amount.toFixed(2), s.currency))
                      .join(' · ')}
                  </span>
                  {group.bank && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => openDialog({ kind: 'account', bankId: group.bank!.id })}
                    >
                      <Plus /> Cuenta en este banco
                    </Button>
                  )}
                </div>
              </div>
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {group.accounts.map((account) => {
                  const balance = balanceOf(account.id);
                  const accountCards = cards.filter((c) => c.accountId === account.id);
                  return (
                    <AccountCard
                      key={account.id}
                      account={account}
                      balance={balance}
                      cards={accountCards}
                      menu={<AccountMenu account={account} />}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}

/** Una moneda: su total con inversiones en grande y el disponible debajo. */
function TotalColumn({
  name,
  code,
  currency,
  available,
  withInvestments,
  invested = 0,
  loading = false,
}: {
  name: string;
  code: string;
  currency?: (typeof CURRENCIES)[number];
  available?: number;
  withInvestments?: number;
  invested?: number;
  loading?: boolean;
}) {
  return (
    <div className="grid gap-1 px-5 py-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{name}</span>
        <span className="rounded-md bg-background px-1.5 py-0.5 text-xs font-medium ring-1 ring-border">
          {code}
        </span>
      </div>
      <span className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
        Con inversiones
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              aria-label={`Qué incluye el total en ${name.toLowerCase()}`}
              className="text-muted-foreground/70 hover:text-foreground"
            >
              <Info className="size-3.5" />
            </button>
          </TooltipTrigger>
          <TooltipContent className="max-w-64">
            Tu disponible más tus inversiones en {name.toLowerCase()}
            {currency
              ? `: ${formatMoney(invested.toFixed(2), currency)} en plazos fijos vigentes y vencidos sin cobrar`
              : ''}
            . Cada una cuenta una sola vez. Las cuentas excluidas de estadísticas no suman.
          </TooltipContent>
        </Tooltip>
      </span>
      {loading || !currency ? (
        <Skeleton className="h-7 w-36" />
      ) : (
        <Money
          amount={withInvestments ?? 0}
          currency={currency}
          className="text-xl font-semibold tabular-nums"
        />
      )}
      {!loading && currency && (
        <span className="flex items-baseline gap-1 text-xs text-muted-foreground tabular-nums">
          Disp. <Money amount={available ?? 0} currency={currency} className="text-xs" />
        </span>
      )}
    </div>
  );
}
