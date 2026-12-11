import type { Account, CreditCard } from '@monetro/shared';
import { LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { AccountAvatar } from '@/components/account-avatar';
import { Money } from '@/components/money';
import { TruncatedText } from '@/components/truncated-text';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { formatMoney, todayInput } from '@/lib/format';
import { yearlyDataQuery } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { CardRow } from './card-row';

/**
 * Card de una cuenta: logo, nombre y moneda a la izquierda, saldo a la derecha; debajo, lo que entró
 * y salió este mes y las tarjetas de la cuenta. El enlace cubre toda la card; el menú y las tarjetas
 * se clickean aparte.
 */
export function AccountCard({
  account,
  balance,
  cards,
  menu,
}: {
  account: Account;
  balance: string | undefined;
  cards: CreditCard[];
  menu: React.ReactNode;
}) {
  const today = todayInput();
  const { data, isPending } = useQuery(
    yearlyDataQuery({
      currency: account.currency,
      year: Number(today.slice(0, 4)),
      accountId: account.id,
      convert: 'false',
    }),
  );
  const month = data?.months.at(-1);
  const income = Number(month?.income ?? 0);
  const expense = Number(month?.expense ?? 0);
  const money = (n: number) => formatMoney(n.toFixed(2), account.currency);

  return (
    <div className="relative grid content-start gap-5 rounded-xl bg-card p-5 text-sm ring-1 ring-foreground/10 transition-colors inset-shadow-[0_1px_0_rgb(255_255_255/0.05)] hover:bg-raised dark:shadow-md dark:shadow-black/30">
      <div className="flex items-center gap-3">
        <AccountAvatar
          account={account}
          className="size-10 text-xl ring-1 ring-foreground/10"
          logoClassName="size-6"
        />
        <div className="grid min-w-0 flex-1 gap-0.5">
          <Link
            to="/accounts/$accountId"
            params={{ accountId: account.id }}
            className="truncate font-medium after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-ring"
          >
            {account.name}
          </Link>
          <span className="flex items-center gap-2 text-xs text-muted-foreground">
            <span className="shrink-0 rounded-md px-1.5 py-0.5 font-medium ring-1 ring-border">
              {account.currency}
            </span>
            <TruncatedText>{account.alias ?? LABELS.currency[account.currency]}</TruncatedText>
            {account.excludeFromStats && <Badge variant="secondary">Fuera de estadísticas</Badge>}
          </span>
        </div>
        <div className="relative z-10 -mr-2">{menu}</div>
      </div>

      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div className="grid gap-1">
          <span className="text-label">Saldo</span>
          {balance === undefined ? (
            <Skeleton className="h-8 w-44" />
          ) : (
            <Money amount={balance} currency={account.currency} className="text-figure" />
          )}
        </div>
        {cards.length > 0 && (
          // Máximo dos tarjetas, la segunda asomando detrás de la primera.
          <div className="flex justify-end">
            {cards.slice(0, 2).map((card, i) => (
              <div
                key={card.id}
                className={cn('relative', i === 0 ? 'z-20' : '-ml-10 z-10 translate-y-1.5')}
              >
                <CardRow card={card} mini />
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-4 border-t pt-4">
        <MonthFlow
          label="Ingresos del mes"
          value={income}
          loading={isPending}
          tone="text-positive"
          money={money}
        />
        <MonthFlow
          label="Gastos del mes"
          value={expense}
          loading={isPending}
          tone="text-negative"
          money={money}
          divided
        />
      </div>
    </div>
  );
}

/** Ingresos o gastos del mes: etiqueta muda y monto; el color solo aparece si hay movimiento. */
function MonthFlow({
  label,
  value,
  loading,
  tone,
  money,
  divided,
}: {
  label: string;
  value: number | undefined;
  loading: boolean;
  tone: string;
  money: (n: number) => string;
  divided?: boolean;
}) {
  return (
    <div className={cn('grid content-start gap-1', divided && 'border-l pl-4')}>
      <span className="text-label">{label}</span>
      {loading ? (
        <Skeleton className="h-5 w-24" />
      ) : (
        <span className={cn('font-medium tabular-nums', value ? tone : 'text-muted-foreground')}>
          {money(value ?? 0)}
        </span>
      )}
    </div>
  );
}
