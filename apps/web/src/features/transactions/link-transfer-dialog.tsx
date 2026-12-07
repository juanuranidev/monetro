import { todayInBuenosAires, type TransactionListItem } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowRight, Check } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { api } from '@/lib/api';
import { formatDateInList, formatMoney } from '@/lib/format';
import { accountsQuery, transactionsQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Días a cada lado de la fecha del movimiento donde se buscan candidatos. */
const WINDOW_DAYS = 10;
const DAY_MS = 86_400_000;

/** Un lado del flujo: la cuenta con su movimiento (o el lugar vacío para elegirlo). */
function Leg({
  account,
  tx,
  empty,
}: {
  account: string;
  tx: TransactionListItem | null;
  empty: string;
}) {
  return (
    <div className="grid min-w-0 gap-0.5 rounded-lg border border-border/70 p-3">
      <span className="text-xs text-muted-foreground">{account || '—'}</span>
      {tx ? (
        <>
          <span className="truncate text-sm font-medium">{tx.description}</span>
          <span className="text-xs text-muted-foreground tabular-nums">
            {formatDateInList(tx.occurredAt)} · {tx.type === 'income' ? '+' : '−'}
            {formatMoney(tx.amount, tx.currency)}
          </span>
        </>
      ) : (
        <span className="text-sm text-muted-foreground">{empty}</span>
      )}
    </div>
  );
}

/**
 * Relaciona este movimiento con otro de otra cuenta propia como transferencia: los dos quedan fuera de
 * estadísticas y comparten el vínculo. Paso 1: elegir la cuenta. Paso 2: elegir el movimiento, que
 * tiene que tener el mismo monto y moneda (la API lo exige).
 */
export function LinkTransferDialog({
  open,
  onOpenChange,
  transaction: t,
  accountName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  transaction: TransactionListItem;
  accountName: (id: string) => string;
}) {
  const accounts = useQuery(accountsQuery);
  const [accountId, setAccountId] = useState<string | null>(null);
  const [picked, setPicked] = useState<TransactionListItem | null>(null);
  // Por defecto solo el mismo día (en Argentina); el switch amplía a WINDOW_DAYS a cada lado.
  const [otherDays, setOtherDays] = useState(false);

  const otherAccounts = (accounts.data ?? []).filter(
    (a) => a.id !== t.accountId && a.currency === t.currency,
  );
  const at = new Date(t.occurredAt).getTime();
  const day = todayInBuenosAires(new Date(t.occurredAt));
  const range = otherDays
    ? {
        from: new Date(at - WINDOW_DAYS * DAY_MS).toISOString(),
        to: new Date(at + WINDOW_DAYS * DAY_MS).toISOString(),
      }
    : {
        from: new Date(`${day}T00:00:00-03:00`).toISOString(),
        to: new Date(`${day}T23:59:59.999-03:00`).toISOString(),
      };
  const candidates = useQuery({
    ...transactionsQuery({
      accountId: accountId ?? undefined,
      type: t.type === 'expense' ? 'income' : 'expense',
      card: 'none',
      ...range,
      limit: 100,
    }),
    enabled: !!accountId,
  });
  // Solo lo que la API acepta: mismo monto, misma moneda y sin vínculo previo.
  const rows = (candidates.data?.items ?? []).filter(
    (c) =>
      c.id !== t.id &&
      c.transferLinkId === null &&
      c.amount === t.amount &&
      c.currency === t.currency,
  );

  const link = useApiMutation(
    () =>
      api(`/transactions/${t.id}/transfer-link`, { method: 'POST', body: { otherId: picked?.id } }),
    [['transactions'], ['balances'], ['dashboard']],
    'Transferencia vinculada',
  );

  const close = () => {
    setAccountId(null);
    setPicked(null);
    setOtherDays(false);
    onOpenChange(false);
  };

  const submit = async () => {
    try {
      await link.mutateAsync(undefined);
      close();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo vincular la transferencia');
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close();
        else onOpenChange(true);
      }}
    >
      <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Relacionar con transferencia</DialogTitle>
          <DialogDescription>
            Elegí la otra cuenta propia y el movimiento de igual monto que es la otra pata. Los dos
            quedan fuera de estadísticas.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3 md:grid-cols-[1fr_auto_1fr] md:items-center">
          <Leg account={accountName(t.accountId)} tx={t} empty="" />
          <ArrowRight className="mx-auto rotate-90 text-muted-foreground md:rotate-0" />
          <Leg
            account={accountId ? accountName(accountId) : ''}
            tx={picked}
            empty={accountId ? 'Elegí un movimiento' : 'Elegí una cuenta'}
          />
        </div>

        <div className="grid gap-2">
          <span className="text-sm font-medium">Cuenta</span>
          {otherAccounts.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No hay otra cuenta en {t.currency} para relacionar.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {otherAccounts.map((a) => (
                <Button
                  key={a.id}
                  size="sm"
                  variant={a.id === accountId ? 'default' : 'outline'}
                  onClick={() => {
                    setAccountId(a.id);
                    setPicked(null);
                  }}
                >
                  {a.name}
                </Button>
              ))}
            </div>
          )}
        </div>

        {accountId && (
          <div className="grid min-h-0 gap-2">
            <div className="flex items-center justify-between gap-4">
              <span className="text-sm font-medium">
                Movimiento de {formatMoney(t.amount, t.currency)}
              </span>
              <label className="flex items-center gap-2 text-sm text-muted-foreground">
                <Switch
                  checked={otherDays}
                  onCheckedChange={(checked) => {
                    setOtherDays(checked);
                    setPicked(null);
                  }}
                  aria-label="Mostrar movimientos de otros días"
                />
                Otros días (±{WINDOW_DAYS})
              </label>
            </div>
            <div className="min-h-0 overflow-y-auto rounded-lg border border-border/70">
              {candidates.isPending ? (
                <p className="p-4 text-sm text-muted-foreground">Buscando…</p>
              ) : rows.length === 0 ? (
                <p className="p-4 text-sm text-muted-foreground">
                  {otherDays
                    ? `No hay movimientos de igual monto sin vincular a ${WINDOW_DAYS} días de esta fecha.`
                    : 'No hay movimientos de igual monto sin vincular en el mismo día. Activá “Otros días” para buscar más cerca o más lejos.'}
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-28">Fecha</TableHead>
                      <TableHead>Descripción</TableHead>
                      <TableHead className="text-right">Monto</TableHead>
                      <TableHead className="w-8" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((c) => {
                      const selected = picked?.id === c.id;
                      return (
                        <TableRow
                          key={c.id}
                          role="button"
                          tabIndex={0}
                          aria-selected={selected}
                          onClick={() => setPicked(c)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') setPicked(c);
                          }}
                          className={cn('cursor-pointer', selected && 'bg-primary/5')}
                        >
                          <TableCell className="tabular-nums text-muted-foreground">
                            {formatDateInList(c.occurredAt)}
                          </TableCell>
                          <TableCell className="max-w-[320px] truncate font-medium">
                            {c.description}
                          </TableCell>
                          <TableCell className="text-right font-semibold tabular-nums">
                            {c.type === 'income' ? '+' : '−'}
                            {formatMoney(c.amount, c.currency)}
                          </TableCell>
                          <TableCell className="pr-4">
                            {selected ? (
                              <Check className="text-primary" />
                            ) : (
                              <Badge
                                variant="outline"
                                className="hidden text-primary sm:inline-flex"
                              >
                                Mismo monto
                              </Badge>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={close}>
            Cancelar
          </Button>
          <Button disabled={!picked || link.isPending} onClick={submit}>
            Vincular
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
