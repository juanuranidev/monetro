import { zodResolver } from '@hookform/resolvers/zod';
import { createFixedDepositSchema } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { normalizeAmount, withAmountFormat } from '@/lib/format';
import { accountsQuery, useApiMutation } from '@/lib/queries';

type Values = z.input<typeof createFixedDepositSchema>;
type Output = z.output<typeof createFixedDepositSchema>;

const isoDate = (d: Date) => d.toLocaleDateString('en-CA');
const daysFromToday = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return isoDate(d);
};

/** Alta a mano. La moneda es la de la cuenta de origen. Se crea la salida de esa cuenta, fuera de estadísticas. */
export function FixedDepositForm({
  defaultAccountId,
  onDone,
}: {
  defaultAccountId?: string;
  onDone: () => void;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(createFixedDepositSchema),
    defaultValues: {
      accountId: defaultAccountId ?? '',
      label: '',
      principal: '',
      tna: '',
      startDate: daysFromToday(0),
      maturityDate: daysFromToday(30),
    },
  });
  const save = useApiMutation(
    (body: Output) => api('/fixed-deposits', { method: 'POST', body }),
    [['fixed-deposits'], ['balances'], ['transactions'], ['dashboard']],
    'Plazo fijo cargado',
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <Controller
        control={form.control}
        name="accountId"
        render={({ field }) => (
          <SelectField
            label="Cuenta de origen (banco)"
            value={field.value}
            onChange={(v) => field.onChange(v ?? '')}
            placeholder="Elegí una cuenta"
            options={accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name} (${a.currency})` }))}
            error={errors.accountId?.message}
          />
        )}
      />
      <FormField
        label="Nombre (opcional)"
        placeholder="Plazo fijo 30 días"
        error={errors.label?.message}
        {...form.register('label', { setValueAs: (v: string) => v.trim() || null })}
      />
      <div className="grid grid-cols-2 gap-4">
        <FormField
          label="Monto colocado"
          inputMode="decimal"
          error={errors.principal?.message}
          {...withAmountFormat(form.register('principal', { setValueAs: normalizeAmount }))}
        />
        <FormField
          label="TNA (%)"
          inputMode="decimal"
          placeholder="25"
          error={errors.tna?.message}
          {...form.register('tna', { setValueAs: normalizeAmount })}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          type="date"
          label="Fecha de inicio"
          error={errors.startDate?.message}
          {...form.register('startDate')}
        />
        <FormField
          type="date"
          label="Vencimiento"
          error={errors.maturityDate?.message}
          {...form.register('maturityDate')}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        Se descuenta el monto de la cuenta de origen como una salida que no cuenta en las estadísticas.
      </p>
      <FormError error={save.error} />
      <FormActions pending={save.isPending} submitLabel="Cargar plazo fijo" />
    </form>
  );
}
