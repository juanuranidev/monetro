import type { FixedDeposit } from '@monetro/shared';
import { todayInBuenosAires } from '@monetro/shared';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { formatDate, formatMoney, normalizeAmount } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

const REFRESH = [['fixed-deposits'], ['balances'], ['transactions'], ['dashboard']];

/** Cobro con la ganancia real que informa el banco. Entran dos movimientos a la cuenta de origen. */
export function FixedDepositSettle({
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

  const settle = useApiMutation(
    () =>
      api(`/fixed-deposits/${deposit.id}/settle`, {
        method: 'POST',
        body: { earnings: normalizeAmount(earnings), date },
      }),
    REFRESH,
    'Cobro registrado',
  );

  const money = (amount: string) => formatMoney(amount, deposit.currency);
  const gain = Number(earnings.replace(',', '.')) || 0;
  const total = Number(deposit.principal) + gain;

  return (
    <form
      className="grid gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        settle.mutate(undefined, { onSuccess: onDone });
      }}
    >
      <p className="text-sm text-muted-foreground">
        {deposit.accountEmoji} {deposit.accountName} ·{' '}
        {deposit.status === 'vencido'
          ? `venció el ${formatDate(deposit.maturityDate)}`
          : 'rescate anticipado'}
      </p>

      <dl className="grid gap-2 rounded-lg border p-4 text-sm">
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Capital (no cuenta en estadísticas)</dt>
          <dd className="font-medium tabular-nums">{money(deposit.principal)}</dd>
        </div>
        <div className="flex justify-between gap-3">
          <dt className="text-muted-foreground">Ganancia (sí cuenta en estadísticas)</dt>
          <dd className="font-medium tabular-nums">
            {formatMoney(String(gain), deposit.currency)}
          </dd>
        </div>
        <div className="flex justify-between gap-3 border-t pt-2">
          <dt className="font-medium">Entra a la cuenta</dt>
          <dd className="font-semibold tabular-nums">
            {formatMoney(String(total), deposit.currency)}
          </dd>
        </div>
      </dl>

      <div className="grid grid-cols-2 gap-4">
        <div className="grid gap-2">
          <Label htmlFor="settle-earnings">Ganancia cobrada</Label>
          <Input
            id="settle-earnings"
            inputMode="decimal"
            value={earnings}
            onChange={(e) => setEarnings(e.target.value)}
          />
          <p className="text-xs text-muted-foreground">Calculada: {money(deposit.interest)}</p>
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
          <p className="text-xs text-muted-foreground">Entre el inicio y hoy.</p>
        </div>
      </div>

      {settle.error && <p className="text-sm text-destructive">{settle.error.message}</p>}
      <div className="flex justify-end">
        <Button type="submit" disabled={settle.isPending}>
          {settle.isPending ? 'Cobrando…' : 'Registrar cobro'}
        </Button>
      </div>
    </form>
  );
}
