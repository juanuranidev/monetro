import type { FixedDeposit, FixedDepositStatus } from '@monetro/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { DialogFooter } from '@/components/ui/dialog';
import { api } from '@/lib/api';
import { formatDate, formatMoney, normalizeAmount } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

const STATUS: Record<FixedDepositStatus, { label: string; className: string }> = {
  vigente: { label: 'Vigente', className: 'bg-primary/15 text-primary' },
  vencido: { label: 'Vencido, sin cobrar', className: 'bg-warning/15 text-warning' },
  cobrado: { label: 'Cobrado', className: 'bg-muted text-muted-foreground' },
};

const REFRESH = [['fixed-deposits'], ['balances'], ['transactions'], ['dashboard']];

export function FixedDepositDetail({
  deposit,
  onDone,
}: {
  deposit: FixedDeposit;
  onDone: () => void;
}) {
  const expected = (Number(deposit.principal) + Number(deposit.interest)).toFixed(2);
  const [amount, setAmount] = useState(expected);
  const [date, setDate] = useState(deposit.maturityDate);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const settle = useApiMutation(
    () =>
      api(`/fixed-deposits/${deposit.id}/settle`, {
        method: 'POST',
        body: { amount: normalizeAmount(amount), date },
      }),
    REFRESH,
    'Cobro registrado',
  );
  const remove = useApiMutation(
    () => api(`/fixed-deposits/${deposit.id}`, { method: 'DELETE' }),
    REFRESH,
    'Plazo fijo eliminado',
  );

  const status = STATUS[deposit.status];
  const money = (amount: string) => formatMoney(amount, deposit.currency);

  return (
    <div className="grid gap-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {deposit.accountEmoji} {deposit.accountName}
          {deposit.label ? ` · ${deposit.label}` : ''}
        </p>
        <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${status.className}`}>
          {status.label}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-sm">
        <Fact label="Capital colocado" value={money(deposit.principal)} />
        <Fact label="TNA" value={`${Number(deposit.tna)}%`} />
        <Fact label="Inicio" value={formatDate(deposit.startDate)} />
        <Fact label="Vencimiento" value={formatDate(deposit.maturityDate)} />
        <Fact label="Interés" value={money(deposit.interest)} />
        <Fact
          label={deposit.status === 'cobrado' ? 'Cobrado' : 'Valor actual'}
          value={money(deposit.status === 'cobrado' ? deposit.settledAmount ?? '0' : deposit.value)}
        />
      </dl>

      {deposit.status === 'vencido' && (
        <form
          className="grid gap-4 rounded-lg border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            settle.mutate(undefined, { onSuccess: onDone });
          }}
        >
          <p className="text-sm font-medium">Cobrar el vencimiento</p>
          <p className="text-xs text-muted-foreground">
            Entra capital + intereses a la cuenta de origen. No cuenta en las estadísticas.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="settle-amount">Monto cobrado</Label>
              <Input
                id="settle-amount"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="settle-date">Fecha de cobro</Label>
              <Input
                id="settle-date"
                type="date"
                value={date}
                min={deposit.maturityDate}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          {settle.error && <p className="text-sm text-destructive">{settle.error.message}</p>}
          <Button type="submit" disabled={settle.isPending} className="justify-self-end">
            {settle.isPending ? 'Cobrando…' : 'Registrar cobro'}
          </Button>
        </form>
      )}

      <DialogFooter className="items-center sm:justify-between">
        {confirmingDelete ? (
          <p className="text-sm text-muted-foreground">
            Se borran el plazo fijo y sus movimientos.
          </p>
        ) : (
          <span />
        )}
        <div className="flex gap-2">
          {confirmingDelete ? (
            <>
              <Button variant="outline" onClick={() => setConfirmingDelete(false)}>
                No, volver
              </Button>
              <Button
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => remove.mutate(undefined, { onSuccess: onDone })}
              >
                Sí, eliminar
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setConfirmingDelete(true)}>
              Eliminar
            </Button>
          )}
        </div>
      </DialogFooter>
    </div>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-medium tabular-nums">{value}</dd>
    </div>
  );
}
