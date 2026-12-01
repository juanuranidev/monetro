import { type FixedDeposit, type FixedDepositStatus, todayInBuenosAires } from '@monetro/shared';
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
  const today = todayInBuenosAires();
  // Lo calculado es solo una referencia: se cobra la ganancia que informa el banco.
  const [earnings, setEarnings] = useState(Number(deposit.interest).toFixed(2));
  const [date, setDate] = useState(deposit.status === 'vencido' ? deposit.maturityDate : today);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const settle = useApiMutation(
    () =>
      api(`/fixed-deposits/${deposit.id}/settle`, {
        method: 'POST',
        body: { earnings: normalizeAmount(earnings), date },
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

      {deposit.status !== 'cobrado' && (
        <form
          className="grid gap-4 rounded-lg border p-4"
          onSubmit={(e) => {
            e.preventDefault();
            settle.mutate(undefined, { onSuccess: onDone });
          }}
        >
          <p className="text-sm font-medium">
            {deposit.status === 'vencido' ? 'Cobrar el vencimiento' : 'Cobrar con rescate anticipado'}
          </p>
          <p className="text-xs text-muted-foreground">
            Entran dos movimientos a la cuenta de origen: el capital, que no cuenta en estadísticas, y
            la ganancia, que sí cuenta. Cargá la ganancia que informó el banco.
          </p>
          <div className="grid grid-cols-2 gap-4">
            <div className="grid gap-2">
              <Label htmlFor="settle-earnings">Ganancia cobrada</Label>
              <Input
                id="settle-earnings"
                inputMode="decimal"
                value={earnings}
                onChange={(e) => setEarnings(e.target.value)}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="settle-date">Fecha de cobro</Label>
              <Input
                id="settle-date"
                type="date"
                value={date}
                min={deposit.startDate}
                max={today}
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
