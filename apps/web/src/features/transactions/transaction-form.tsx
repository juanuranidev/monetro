import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  type Category,
  type CreditCard,
  CURRENCIES,
  createTransactionSchema,
  LABELS,
  type Transaction,
  TRANSACTION_STATUSES,
  TRANSACTION_TYPES,
  transactionStatusSchema,
} from '@monetro/shared';
import { useEffect } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDelete } from '@/components/confirm-delete';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { fromDateInput, normalizeAmount, toDateInput, todayInput } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

// El formulario usa una fecha "AAAA-MM-DD" en lugar del ISO completo de la API.
const formSchema = createTransactionSchema.omit({ occurredAt: true }).extend({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Ingresá una fecha'),
  // Solo al editar: las altas manuales siempre quedan confirmadas.
  status: transactionStatusSchema.optional(),
});
type Values = z.input<typeof formSchema>;
type Output = z.output<typeof formSchema>;

const REFRESH = [['transactions'], ['balances']];

export function TransactionForm({
  transaction,
  accounts,
  cards,
  categories,
  onDone,
}: {
  transaction?: Transaction;
  accounts: Account[];
  cards: CreditCard[];
  categories: Category[];
  onDone: () => void;
}) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(formSchema),
    defaultValues: transaction
      ? {
          ...transaction,
          amount: String(Number(transaction.amount)),
          date: toDateInput(transaction.occurredAt),
        }
      : {
          type: 'expense',
          currency: accounts[0]?.currency ?? 'ARS',
          accountId: accounts[0]?.id,
          creditCardId: null,
          categoryId: null,
          date: todayInput(),
          excludeFromStats: false,
        },
  });
  const save = useApiMutation(({ date, ...v }: Output) => {
    const body = { ...v, occurredAt: fromDateInput(date) };
    return transaction
      ? api(`/transactions/${transaction.id}`, { method: 'PATCH', body })
      : api('/transactions', { method: 'POST', body });
  }, REFRESH);
  const remove = useApiMutation(
    () => api(`/transactions/${transaction!.id}`, { method: 'DELETE' }),
    REFRESH,
  );

  const [accountId, creditCardId] = useWatch({
    control: form.control,
    name: ['accountId', 'creditCardId'],
  });
  const accountCards = cards.filter((c) => c.accountId === accountId);

  // Sin tarjeta, la moneda es la de la cuenta; la tarjeta tiene que ser de la cuenta elegida.
  useEffect(() => {
    if (creditCardId && !cards.some((c) => c.id === creditCardId && c.accountId === accountId)) {
      form.setValue('creditCardId', null);
    }
    const currency = accounts.find((a) => a.id === accountId)?.currency;
    if (!creditCardId && currency) form.setValue('currency', currency);
  }, [accountId, creditCardId, accounts, cards, form]);

  const { errors } = form.formState;

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <div className="grid grid-cols-2 gap-4">
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <SelectField
              label="Tipo"
              value={field.value}
              onChange={field.onChange}
              options={TRANSACTION_TYPES.map((t) => ({
                value: t,
                label: LABELS.transactionType[t],
              }))}
              error={errors.type?.message}
            />
          )}
        />
        <FormField label="Fecha" type="date" error={errors.date?.message} {...form.register('date')} />
      </div>
      <FormField
        label="Descripción"
        placeholder="Supermercado Coto"
        error={errors.description?.message}
        {...form.register('description')}
      />
      <div className="grid grid-cols-[1fr_auto] gap-4">
        <FormField
          label="Monto"
          inputMode="decimal"
          placeholder="0,00"
          error={errors.amount?.message}
          {...form.register('amount', { setValueAs: normalizeAmount })}
        />
        <Controller
          control={form.control}
          name="currency"
          render={({ field }) => (
            <SelectField
              label="Moneda"
              value={field.value}
              onChange={field.onChange}
              options={CURRENCIES.map((c) => ({ value: c, label: c }))}
              disabled={!creditCardId}
              error={errors.currency?.message}
            />
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Controller
          control={form.control}
          name="accountId"
          render={({ field }) => (
            <SelectField
              label="Cuenta"
              value={field.value}
              onChange={field.onChange}
              placeholder="Elegí una cuenta"
              options={accounts.map((a) => ({ value: a.id, label: a.name }))}
              error={errors.accountId?.message}
            />
          )}
        />
        <Controller
          control={form.control}
          name="creditCardId"
          render={({ field }) => (
            <SelectField
              label="Tarjeta"
              value={field.value}
              onChange={field.onChange}
              emptyLabel="Sin tarjeta"
              options={accountCards.map((c) => ({ value: c.id, label: c.name }))}
              disabled={accountCards.length === 0}
            />
          )}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <Controller
          control={form.control}
          name="categoryId"
          render={({ field }) => (
            <SelectField
              label="Categoría"
              value={field.value}
              onChange={field.onChange}
              emptyLabel="Sin categoría"
              options={categories.map((c) => ({ value: c.id, label: c.name }))}
            />
          )}
        />
        {transaction && (
          <Controller
            control={form.control}
            name="status"
            render={({ field }) => (
              <SelectField
                label="Estado"
                value={field.value}
                onChange={field.onChange}
                options={TRANSACTION_STATUSES.map((s) => ({
                  value: s,
                  label: LABELS.transactionStatus[s],
                }))}
              />
            )}
          />
        )}
      </div>
      <Controller
        control={form.control}
        name="excludeFromStats"
        render={({ field }) => (
          <div className="flex items-center gap-2">
            <Checkbox
              id="exclude-transaction"
              checked={field.value}
              onCheckedChange={(v) => field.onChange(v === true)}
            />
            <Label htmlFor="exclude-transaction">Excluir de las estadísticas</Label>
          </div>
        )}
      />
      <FormError error={save.error} />
      <div className="flex items-center gap-2">
        {transaction && (
          <ConfirmDelete
            label="Borrar movimiento"
            title="¿Borrar este movimiento?"
            description={transaction.description}
            onConfirm={() => remove.mutateAsync(undefined).then(onDone)}
          />
        )}
        <Button type="submit" className="flex-1" disabled={save.isPending}>
          {save.isPending ? 'Guardando…' : 'Guardar'}
        </Button>
      </div>
    </form>
  );
}
