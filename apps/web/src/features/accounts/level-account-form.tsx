import { zodResolver } from '@hookform/resolvers/zod';
import { type Account, type AdjustBalanceResult, adjustBalanceSchema } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { Money } from '@/components/money';
import { api } from '@/lib/api';
import { formatMoney, normalizeAmount, withAmountFormat } from '@/lib/format';
import { balancesQuery, useApiMutation } from '@/lib/queries';

const schema = adjustBalanceSchema.pick({ bankBalance: true });
type Values = z.input<typeof schema>;

/** Nivelar: el usuario pone el saldo que ve en su banco; la API crea el ajuste por la diferencia. */
export function LevelAccountForm({ account, onDone }: { account: Account; onDone: () => void }) {
  const { data: balances = [] } = useQuery(balancesQuery);
  const balance = balances.find((b) => b.accountId === account.id)?.balance;
  const form = useForm<Values>({ resolver: zodResolver(schema) });
  const { errors } = form.formState;
  const level = useApiMutation(
    (bankBalance: string) =>
      api<AdjustBalanceResult>(`/transactions/adjust-balance/${account.id}`, {
        method: 'POST',
        body: { bankBalance, currency: account.currency },
      }),
    [['balances'], ['transactions'], ['dashboard']],
  );

  const submit = form.handleSubmit((v) =>
    level.mutate(v.bankBalance, {
      onSuccess: ({ difference, transaction }) => {
        const diff = Number(difference);
        if (!transaction) toast.success('Ya coincide con el banco: no hizo falta ajustar');
        else if (diff < 0)
          toast.success(`Se restaron ${formatMoney(String(-diff), account.currency)} de ajuste`);
        else toast.success(`Se sumaron ${formatMoney(difference, account.currency)} de ajuste`);
        onDone();
      },
      onError: (e) => form.setError('bankBalance', { message: e.message }),
    }),
  );

  return (
    <form className="grid gap-5" noValidate onSubmit={submit}>
      <div className="grid gap-1 rounded-lg border bg-muted/40 p-3">
        <span className="text-xs text-muted-foreground">Saldo en Monetro</span>
        {balance === undefined ? (
          <span className="text-sm text-muted-foreground">—</span>
        ) : (
          <Money amount={balance} currency={account.currency} className="text-xl font-semibold" />
        )}
      </div>

      <FormField
        label="Saldo real en el banco"
        inputMode="decimal"
        placeholder="0,00"
        error={errors.bankBalance?.message}
        {...withAmountFormat(form.register('bankBalance', { setValueAs: normalizeAmount }))}
      />
      <p className="text-xs text-muted-foreground">
        Monetro crea un movimiento por la diferencia. Suma al saldo, pero no cuenta en las
        estadísticas: no es un gasto ni un ingreso real.
      </p>

      <FormActions pending={level.isPending} submitLabel="Nivelar" />
    </form>
  );
}
