import type { Transaction, TransferSuggestion } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ArrowRight, ArrowsLeftRight } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { formatDateInList, formatMoney } from '@/lib/format';
import { accountsQuery, transferSuggestionsQuery, useApiMutation } from '@/lib/queries';

const REFRESH = [['transactions'], ['balances'], ['dashboard'], ['transfer-suggestions']];

/** Aviso arriba de Movimientos: hay pares que parecen transferencias entre tus cuentas. */
export function TransferSuggestionsBanner() {
  const { data = [] } = useQuery(transferSuggestionsQuery);
  const [open, setOpen] = useState(false);
  if (data.length === 0) return null;
  return (
    <>
      <div className="mb-4 flex items-center justify-between gap-4 rounded-lg border bg-muted/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-3">
          <ArrowsLeftRight className="size-4 shrink-0 text-muted-foreground" />
          <p className="text-sm">
            {data.length === 1
              ? '1 posible transferencia entre tus cuentas'
              : `${data.length} posibles transferencias entre tus cuentas`}
          </p>
        </div>
        <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
          Revisar
        </Button>
      </div>
      <TransferSuggestionsDialog open={open} onOpenChange={setOpen} suggestions={data} />
    </>
  );
}

function Leg({ tx, account }: { tx: Transaction; account: string }) {
  return (
    <div className="grid min-w-0 gap-0.5">
      <span className="truncate text-xs text-muted-foreground">{account}</span>
      <span className="truncate text-sm font-medium" title={tx.description}>
        {tx.description}
      </span>
      <span className="text-xs text-muted-foreground tabular-nums">
        {formatDateInList(tx.occurredAt)} · {tx.type === 'income' ? '+' : '−'}
        {formatMoney(tx.amount, tx.currency)}
      </span>
    </div>
  );
}

function TransferSuggestionsDialog({
  open,
  onOpenChange,
  suggestions,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  suggestions: TransferSuggestion[];
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? 'Cuenta';
  const link = useApiMutation(
    (s: TransferSuggestion) =>
      api(`/transactions/${s.expense.id}/transfer-link`, {
        method: 'POST',
        body: { otherId: s.income.id },
      }),
    REFRESH,
    'Transferencia vinculada',
  );
  const dismiss = useApiMutation(
    (s: TransferSuggestion) =>
      api('/transactions/transfer-suggestions/dismiss', {
        method: 'POST',
        body: { incomeId: s.income.id, expenseId: s.expense.id },
      }),
    REFRESH,
  );
  const busy = link.isPending || dismiss.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Posibles transferencias</DialogTitle>
          <DialogDescription>
            Mismo monto, de un gasto a un ingreso en cuentas distintas. Al vincular, los dos
            movimientos quedan fuera de las estadísticas.
          </DialogDescription>
        </DialogHeader>
        {suggestions.length === 0 && (
          <p className="py-6 text-center text-sm text-muted-foreground">No quedan pares.</p>
        )}
        <ul className="grid gap-3">
          {suggestions.map((s) => (
            <li
              key={`${s.expense.id}-${s.income.id}`}
              className="grid gap-3 rounded-lg border p-3 md:grid-cols-[1fr_auto_1fr_auto] md:items-center"
            >
              <Leg tx={s.expense} account={nameOf(s.expense.accountId)} />
              <ArrowRight className="hidden size-4 text-muted-foreground md:block" />
              <Leg tx={s.income} account={nameOf(s.income.accountId)} />
              <div className="flex flex-wrap items-center justify-end gap-2">
                {s.ambiguous && (
                  <Badge variant="outline" title="Una de las patas encaja con más de un movimiento">
                    Dudoso
                  </Badge>
                )}
                <Button size="sm" disabled={busy} onClick={() => link.mutate(s)}>
                  Vincular
                </Button>
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => dismiss.mutate(s)}>
                  No lo es
                </Button>
              </div>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}
