import { zodResolver } from '@hookform/resolvers/zod';
import {
  createRecurringExpenseSchema,
  CURRENCIES,
  type KnownSubscription,
  LABELS,
  RECURRING_INTERVAL_LABELS,
  RECURRING_INTERVALS,
  type RecurringExpense,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { normalizeAmount, withAmountFormat } from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery, useApiMutation } from '@/lib/queries';
import type { RecurringDraft } from './from-expenses';

type Values = z.input<typeof createRecurringExpenseSchema>;
type Output = z.output<typeof createRecurringExpenseSchema>;

const currentPeriod = () => new Date().toLocaleDateString('en-CA').slice(0, 7);

/** Alta y edición de un gasto recurrente. La moneda sale de la cuenta elegida. */
export function RecurringExpenseForm({
  expense,
  preset,
  draft,
  onDone,
}: {
  expense?: RecurringExpense;
  /** Suscripción conocida: precarga nombre y texto para encontrar el cobro. */
  preset?: KnownSubscription;
  /** Sale de un gasto que ya existe: viene todo completo. */
  draft?: RecurringDraft;
  onDone: () => void;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(createRecurringExpenseSchema),
    defaultValues: expense
      ? {
          name: expense.name,
          amount: expense.amount,
          accountId: expense.accountId,
          creditCardId: expense.creditCardId,
          currency: expense.currency,
          categoryId: expense.categoryId,
          intervalMonths: expense.intervalMonths,
          dayOfMonth: expense.dayOfMonth,
          startPeriod: expense.startPeriod,
          endPeriod: expense.endPeriod,
          matchHint: expense.matchHint,
        }
      : {
          name: preset?.name ?? '',
          amount: '',
          accountId: '',
          creditCardId: null,
          currency: 'ARS',
          categoryId: null,
          intervalMonths: 1,
          dayOfMonth: 1,
          startPeriod: currentPeriod(),
          endPeriod: null,
          matchHint: preset?.matchHint ?? null,
          ...draft,
        },
  });
  const save = useApiMutation(
    (body: Output & { applyToFuture?: boolean }) =>
      expense
        ? api(`/recurring-expenses/${expense.id}`, { method: 'PATCH', body })
        : api('/recurring-expenses', { method: 'POST', body }),
    [['recurring-expenses']],
    expense ? 'Gasto recurrente actualizado' : 'Gasto recurrente cargado',
  );
  // Al editar, un checkbox decide si el cambio también sigue a los meses que faltan pagar.
  const [applyToFuture, setApplyToFuture] = useState(false);
  const { errors } = form.formState;
  const [accountId, creditCardId] = useWatch({
    control: form.control,
    name: ['accountId', 'creditCardId'],
  });
  const accountCards = cards.filter((c) => c.accountId === accountId);

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) =>
        save.mutate(
          { ...v, applyToFuture: expense ? applyToFuture : false },
          { onSuccess: onDone },
        ),
      )}
    >
      <FormField
        label="Nombre"
        placeholder="Alquiler"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <div className="grid grid-cols-2 gap-4">
        <FormField
          label="Monto"
          inputMode="decimal"
          error={errors.amount?.message}
          {...withAmountFormat(form.register('amount', { setValueAs: normalizeAmount }))}
        />
        <FormField
          type="number"
          min={1}
          max={31}
          label="Día de vencimiento"
          error={errors.dayOfMonth?.message}
          {...form.register('dayOfMonth')}
        />
      </div>
      <Controller
        control={form.control}
        name="accountId"
        render={({ field }) => (
          <SelectField
            label="Cuenta por defecto"
            value={field.value}
            onChange={(v) => {
              field.onChange(v ?? '');
              // La tarjeta es de la cuenta anterior.
              if (v !== field.value) form.setValue('creditCardId', null);
            }}
            placeholder="Elegí una cuenta"
            options={accounts.map((a) => ({
              value: a.id,
              label: `${a.emoji} ${a.name} (${a.currency})`,
            }))}
            error={errors.accountId?.message}
          />
        )}
      />
      {accountCards.length > 0 && (
        <div className="grid grid-cols-2 gap-4">
          <Controller
            control={form.control}
            name="creditCardId"
            render={({ field }) => (
              <SelectField
                label="Tarjeta (opcional)"
                value={field.value}
                onChange={field.onChange}
                emptyLabel="Sin tarjeta"
                options={accountCards.map((c) => ({ value: c.id, label: c.name }))}
              />
            )}
          />
          {/* Sin tarjeta manda la moneda de la cuenta. */}
          {creditCardId && (
            <Controller
              control={form.control}
              name="currency"
              render={({ field }) => (
                <SelectField
                  label="Moneda"
                  value={field.value}
                  onChange={field.onChange}
                  options={CURRENCIES.map((c) => ({ value: c, label: LABELS.currency[c] }))}
                />
              )}
            />
          )}
        </div>
      )}
      <Controller
        control={form.control}
        name="intervalMonths"
        render={({ field }) => (
          <SelectField
            label="Frecuencia"
            value={String(field.value)}
            onChange={(v) => field.onChange(Number(v))}
            options={RECURRING_INTERVALS.map((n) => ({
              value: String(n),
              label: RECURRING_INTERVAL_LABELS[n],
            }))}
          />
        )}
      />
      <Controller
        control={form.control}
        name="categoryId"
        render={({ field }) => (
          <SelectField
            label="Categoría (opcional)"
            value={field.value ?? ''}
            onChange={(v) => field.onChange(v || null)}
            placeholder="Sin categoría"
            options={categories.map((c) => ({ value: c.id, label: c.name }))}
          />
        )}
      />
      <div className="grid grid-cols-2 gap-4">
        <FormField
          type="month"
          label="Desde"
          error={errors.startPeriod?.message}
          {...form.register('startPeriod')}
        />
        <FormField
          type="month"
          label="Hasta (opcional)"
          error={errors.endPeriod?.message}
          {...form.register('endPeriod', { setValueAs: (v: string) => v || null })}
        />
      </div>
      <FormField
        label="Texto del movimiento (opcional)"
        placeholder="Consorcio"
        error={errors.matchHint?.message}
        {...form.register('matchHint', { setValueAs: (v: string | null) => v?.trim() || null })}
      />
      <p className="-mt-3 text-xs text-muted-foreground">
        Una palabra que suele aparecer en el movimiento del pago. Sirve para sugerirlo.
      </p>
      <p className="text-xs text-muted-foreground">
        Sin "hasta", el gasto no termina. Solo marca lo que toca pagar: no crea movimientos solo.
        {draft?.fromTransactionId && ' El gasto elegido queda como pago de su mes.'}
      </p>
      {expense && (
        <div className="-mt-2 flex items-start gap-2">
          <Checkbox
            id="apply-to-future"
            checked={applyToFuture}
            onCheckedChange={(v) => setApplyToFuture(v === true)}
            className="mt-0.5"
          />
          <div className="grid gap-0.5">
            <Label htmlFor="apply-to-future">Aplicar también a los meses que faltan pagar</Label>
            <p className="text-xs text-muted-foreground">
              Sin marcarlo, el cambio queda solo en este gasto.
            </p>
          </div>
        </div>
      )}
      <FormError error={save.error} />
      <FormActions
        pending={save.isPending}
        submitLabel={expense ? 'Guardar' : 'Cargar gasto recurrente'}
      />
    </form>
  );
}
