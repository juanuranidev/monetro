import { zodResolver } from '@hookform/resolvers/zod';
import {
  createRecurringExpenseSchema,
  type KnownSubscription,
  type RecurringExpense,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { Button } from '@/components/ui/button';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { normalizeAmount, withAmountFormat } from '@/lib/format';
import {
  accountsQuery,
  categoriesQuery,
  useApiMutation,
} from '@/lib/queries';

type Values = z.input<typeof createRecurringExpenseSchema>;
type Output = z.output<typeof createRecurringExpenseSchema>;

const currentPeriod = () => new Date().toLocaleDateString('en-CA').slice(0, 7);

/** Alta y edición de un gasto recurrente. La moneda sale de la cuenta elegida. */
export function RecurringExpenseForm({
  expense,
  preset,
  onDone,
}: {
  expense?: RecurringExpense;
  /** Suscripción conocida: precarga nombre y texto para encontrar el cobro. */
  preset?: KnownSubscription;
  onDone: () => void;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(createRecurringExpenseSchema),
    defaultValues: expense
      ? {
          name: expense.name,
          amount: expense.amount,
          accountId: expense.accountId,
          categoryId: expense.categoryId,
          dayOfMonth: expense.dayOfMonth,
          startPeriod: expense.startPeriod,
          endPeriod: expense.endPeriod,
          matchHint: expense.matchHint,
        }
      : {
          name: preset?.name ?? '',
          amount: '',
          accountId: '',
          categoryId: null,
          dayOfMonth: 1,
          startPeriod: currentPeriod(),
          endPeriod: null,
          matchHint: preset?.matchHint ?? null,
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
  // Al editar se pregunta antes de guardar: el cambio puede quedarse solo en este gasto o seguir a los meses que faltan.
  const [ask, setAsk] = useState<Output | null>(null);
  const { errors } = form.formState;

  const saveWith = (body: Output, applyToFuture: boolean) =>
    save.mutate({ ...body, applyToFuture }, { onSuccess: onDone });

  if (ask) {
    return (
      <div className="grid gap-5">
        <p className="text-sm">
          ¿Querés que el cambio también se aplique a los meses que faltan pagar?
        </p>
        <FormError error={save.error} />
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button variant="outline" onClick={() => saveWith(ask, false)} disabled={save.isPending}>
            Solo este gasto
          </Button>
          <Button onClick={() => saveWith(ask, true)} disabled={save.isPending}>
            Este y los futuros
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => (expense ? setAsk(v) : saveWith(v, false)))}
    >
      <FormField
        label="Nombre"
        placeholder="Alquiler"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <div className="grid grid-cols-2 gap-4">
        <FormField
          label="Monto mensual"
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
            onChange={(v) => field.onChange(v ?? '')}
            placeholder="Elegí una cuenta"
            options={accounts.map((a) => ({
              value: a.id,
              label: `${a.emoji} ${a.name} (${a.currency})`,
            }))}
            error={errors.accountId?.message}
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
            options={categories.map((c) => ({ value: c.id, label: `${c.emoji} ${c.name}` }))}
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
        Sin "hasta", el gasto sigue todos los meses. Por ahora solo marca lo que toca pagar: no crea
        movimientos.
      </p>
      <FormError error={save.error} />
      <FormActions
        pending={save.isPending}
        submitLabel={expense ? 'Guardar' : 'Cargar gasto recurrente'}
      />
    </form>
  );
}
