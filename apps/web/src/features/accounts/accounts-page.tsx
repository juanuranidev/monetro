import { CURRENCIES, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { CreditCard, Plus, WalletCards } from 'lucide-react';
import { Money } from '@/components/money';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { accountsQuery, balancesQuery, cardsQuery } from '@/lib/queries';
import { AccountMenu } from './account-menu';
import { CardRow } from './card-row';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function AccountsPage() {
  const openDialog = useOpenDialog();
  const { data: accounts = [], isPending } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: balances = [] } = useQuery(balancesQuery);
  const balanceOf = (id: string) => balances.find((b) => b.accountId === id)?.balance;

  const totals = CURRENCIES.map((currency) => ({
    currency,
    total: accounts
      .filter((a) => a.currency === currency && !a.excludeFromStats)
      .reduce((sum, a) => sum + Number(balanceOf(a.id) ?? 0), 0),
    count: accounts.filter((a) => a.currency === currency).length,
  })).filter((t) => t.count > 0);

  return (
    <>
      <PageTutorial tutorial="cuentas" />
      <PageHeader
        title="Cuentas"
        description="Tus cuentas, billeteras y tarjetas, con el saldo de cada una."
        actions={
          <>
            {accounts.length > 0 && (
              <Button
                variant="outline"
                data-tutorial="accounts-card"
                onClick={() => openDialog({ kind: 'card' })}
              >
                <CreditCard /> Nueva tarjeta
              </Button>
            )}
            <Button data-tutorial="accounts-new" onClick={() => openDialog({ kind: 'account' })}>
              <Plus /> Nueva cuenta
            </Button>
          </>
        }
      />

      {totals.length > 0 && (
        <div className="mb-6 flex flex-wrap gap-x-8 gap-y-2 rounded-lg px-4 py-3 ring-1 ring-foreground/[0.06]">
          {totals.map((t) => (
            <div key={t.currency} className="flex items-baseline gap-3">
              <span className="text-sm text-muted-foreground">
                Total en {LABELS.currency[t.currency].toLowerCase()}
              </span>
              <Money
                amount={t.total}
                currency={t.currency}
                animate="always"
                className="text-xl font-semibold"
              />
            </div>
          ))}
        </div>
      )}

      {isPending ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-40 rounded-xl" />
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
                    <span
                      aria-hidden
                      className="grid size-11 shrink-0 place-items-center rounded-xl bg-muted text-2xl"
                    >
                      {account.emoji}
                    </span>
                    <div className="grid min-w-0 flex-1 gap-0.5">
                      {/* El enlace cubre toda la card; lo de encima (tarjetas, menú) se clickea aparte. */}
                      <Link
                        to="/cuentas/$accountId"
                        params={{ accountId: account.id }}
                        className="truncate font-medium after:absolute after:inset-0 focus-visible:outline-none"
                      >
                        {account.name}
                      </Link>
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
                      animate="change"
                      amount={balance}
                      currency={account.currency}
                      className="text-2xl font-semibold"
                    />
                  )}
                  {accountCards.length > 0 && (
                    <div className="grid gap-3 border-t pt-4">
                      {accountCards.map((card) => (
                        <CardRow key={card.id} card={card} />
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
