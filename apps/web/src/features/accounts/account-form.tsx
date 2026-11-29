import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  CURRENCIES,
  createAccountSchema,
  LABELS,
} from '@monetro/shared';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormError } from '@/features/auth/auth-card';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { normalizeAmount } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

type Values = z.input<typeof createAccountSchema>;

export function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const form = useForm<Values, unknown, z.output<typeof createAccountSchema>>({
    resolver: zodResolver(createAccountSchema),
    defaultValues: account
      ? {
          name: account.name,
          currency: account.currency,
          initialBalance: String(Number(account.initialBalance)),
          excludeFromStats: account.excludeFromStats,
        }
      : { currency: 'ARS', initialBalance: '0', excludeFromStats: false },
  });
  const save = useApiMutation(
    ({ currency, ...rest }: z.output<typeof createAccountSchema>) =>
      account
        ? api(`/accounts/${account.id}`, { method: 'PATCH', body: rest })
        : api('/accounts', { method: 'POST', body: { currency, ...rest } }),
    [['accounts'], ['balances']],
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <FormField
        label="Nombre"
        placeholder="Santander pesos"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <Controller
        control={form.control}
        name="currency"
        render={({ field }) => (
          <SelectField
            label="Moneda"
            value={field.value}
            onChange={field.onChange}
            options={CURRENCIES.map((c) => ({ value: c, label: `${LABELS.currency[c]} (${c})` }))}
            disabled={!!account}
            error={errors.currency?.message}
          />
        )}
      />
      <FormField
        label="Saldo inicial"
        inputMode="decimal"
        error={errors.initialBalance?.message}
        {...form.register('initialBalance', { setValueAs: normalizeAmount })}
      />
      <Controller
        control={form.control}
        name="excludeFromStats"
        render={({ field }) => (
          <div className="flex items-center gap-2">
            <Checkbox
              id="exclude-account"
              checked={field.value}
              onCheckedChange={(v) => field.onChange(v === true)}
            />
            <Label htmlFor="exclude-account">Excluir de las estadísticas</Label>
          </div>
        )}
      />
      <FormError error={save.error} />
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  );
}
