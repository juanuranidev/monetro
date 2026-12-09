import {
  type Category,
  type CreateRecurringExpenseInput,
  RECURRING_INTERVAL_LABELS,
  type RecurringCandidate,
  type Transaction,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { CategoryIcon } from '@/components/category-icon';
import { Money } from '@/components/money';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { amountInput, formatDate, toDateInput } from '@/lib/format';
import {
  accountsQuery,
  cardsQuery,
  categoriesQuery,
  recurringCandidatesQuery,
  transactionsQuery,
} from '@/lib/queries';
import { cn } from '@/lib/utils';

export type RecurringDraft = Partial<CreateRecurringExpenseInput>;

/** El formulario de gasto recurrente ya completo a partir de un gasto que existe. */
export function draftFromTransaction(t: Transaction): RecurringDraft {
  const date = toDateInput(t.occurredAt);
  return {
    name: t.description.slice(0, 80),
    amount: amountInput(t.amount),
    currency: t.currency,
    accountId: t.accountId,
    creditCardId: t.creditCardId,
    categoryId: t.categoryId,
    dayOfMonth: Number(date.slice(8)),
    startPeriod: date.slice(0, 7),
    matchHint: t.description.slice(0, 80),
    fromTransactionId: t.id,
  };
}

const draftFromCandidate = ({
  transactionId,
  times: _,
  ...c
}: RecurringCandidate): RecurringDraft => ({
  ...c,
  amount: amountInput(c.amount),
  fromTransactionId: transactionId,
});

/** Elegir de dónde sale el gasto recurrente: uno que la app ve repetirse o cualquier gasto reciente. */
export function FromExpenses() {
  const openDialog = useOpenDialog();
  const [q, setQ] = useState('');
  const candidates = useQuery(recurringCandidatesQuery);
  const recent = useQuery(
    transactionsQuery({ type: 'expense', limit: 25, ...(q.trim() && { q: q.trim() }) }),
  );
  // Un ajuste de saldo no es un gasto que se pague. El resto se muestra, marcado.
  const expenses = recent.data?.items.filter((t) => t.source !== 'adjustment').slice(0, 10);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const categoryOf = (id: string | null) => categories.find((c) => c.id === id);
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);

  const paidWith = (e: { accountId: string; creditCardId: string | null }) =>
    cards.find((c) => c.id === e.creditCardId)?.name ??
    accounts.find((a) => a.id === e.accountId)?.name;
  const use = (draft: RecurringDraft) => openDialog({ kind: 'recurring-expense', draft });

  return (
    // grid-cols-1 (mínimo 0): sin esto, una descripción larga ensancha todo y los montos se salen.
    <div className="grid grid-cols-1 gap-5">
      <section className="grid grid-cols-1 gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">Se vienen repitiendo</h3>
        {candidates.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : candidates.data?.length ? (
          <ul className="divide-y rounded-lg border">
            {candidates.data.map((c) => (
              <Option
                key={c.transactionId}
                title={c.name}
                detail={`${RECURRING_INTERVAL_LABELS[c.intervalMonths]} · ${c.times} veces · ${paidWith(c) ?? ''}`}
                amount={c.amount}
                currency={c.currency}
                category={categoryOf(c.categoryId)}
                onClick={() => use(draftFromCandidate(c))}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed px-4 py-4 text-center text-sm text-muted-foreground">
            Todavía no hay gastos que se repitan. Elegí uno de abajo.
          </p>
        )}
      </section>

      <section className="grid grid-cols-1 gap-2">
        <h3 className="text-xs font-medium text-muted-foreground">Gastos recientes</h3>
        <Input
          type="search"
          aria-label="Buscar un gasto"
          placeholder="Buscar por descripción o monto"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        {recent.isPending ? (
          <Skeleton className="h-12 w-full" />
        ) : expenses?.length ? (
          <ul className="divide-y rounded-lg border">
            {expenses.map((t) => (
              <Option
                key={t.id}
                title={t.description}
                detail={`${formatDate(t.occurredAt)} · ${paidWith(t) ?? ''}`}
                amount={t.amount}
                currency={t.currency}
                category={categoryOf(t.categoryId)}
                marks={[
                  t.status === 'pending_review' && 'Pendiente',
                  t.transferLinkId && 'Transferencia',
                  (t.excludeFromStats || t.accountExcludedFromStats) && 'No cuenta en estadísticas',
                ].filter((m): m is string => !!m)}
                onClick={() => use(draftFromTransaction(t))}
              />
            ))}
          </ul>
        ) : (
          <p className="rounded-lg border border-dashed px-4 py-4 text-center text-sm text-muted-foreground">
            No hay gastos que coincidan.
          </p>
        )}
      </section>
    </div>
  );
}

function Option({
  title,
  detail,
  amount,
  currency,
  category,
  marks = [],
  onClick,
}: {
  title: string;
  detail: string;
  amount: string;
  currency: Transaction['currency'];
  category: Category | undefined;
  marks?: string[];
  onClick: () => void;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className="flex w-full items-center gap-3 px-3 py-2 text-left transition-colors hover:bg-muted/50"
      >
        <span className="min-w-0 flex-1" title={title}>
          <span className="block truncate text-sm">{title}</span>
          <span className="block truncate text-xs text-muted-foreground">{detail}</span>
          <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            {category ? (
              <span className="inline-flex min-w-0 items-center gap-1">
                <CategoryIcon category={category} className="size-3.5" />
                <span className="truncate">{category.name}</span>
              </span>
            ) : (
              'Sin categoría'
            )}
            {marks.map((mark) => (
              <Badge
                key={mark}
                variant="secondary"
                className={cn('font-normal', mark === 'Pendiente' && 'bg-warning/15 text-warning')}
              >
                {mark}
              </Badge>
            ))}
          </span>
        </span>
        <Money amount={amount} currency={currency} className="shrink-0 text-sm font-medium" />
      </button>
    </li>
  );
}
