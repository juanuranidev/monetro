import { zodResolver } from '@hookform/resolvers/zod';
import {
  CURRENCIES,
  createTransactionSchema,
  LABELS,
  type Transaction,
  TRANSACTION_STATUSES,
  type TransactionType,
  transactionStatusSchema,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { RefreshCw, Trash2 } from '@/components/icons';
import { useEffect, useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { FormActions } from '@/components/form-dialog';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormError } from '@/features/auth/auth-card';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { draftFromTransaction } from '@/features/recurring-expenses/from-expenses';
import { api } from '@/lib/api';
import {
  amountInput,
  fromDateInput,
  normalizeAmount,
  toDateInput,
  todayInput,
  withAmountFormat,
} from '@/lib/format';
import { accountsQuery, cardsQuery, categoriesQuery, useApiMutation } from '@/lib/queries';
import { TransactionOrigin } from './transaction-origin';
import { cn } from '@/lib/utils';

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
  defaultType = 'expense',
  defaultAccountId,
  defaultCardId,
  onDone,
}: {
  transaction?: Transaction;
  defaultType?: TransactionType;
  defaultAccountId?: string;
  /** Alta desde una tarjeta: el consumo es de esa tarjeta. Desde cuentas no hay tarjeta. */
  defaultCardId?: string;
  onDone: () => void;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const openDialog = useOpenDialog();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const amountId = useId();
  const firstAccount = accounts.find((a) => a.id === defaultAccountId) ?? accounts[0];

  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(formSchema),
    defaultValues: transaction
      ? {
          ...transaction,
          amount: amountInput(transaction.amount),
          date: toDateInput(transaction.occurredAt),
        }
      : {
          type: defaultType,
          currency: firstAccount?.currency ?? 'ARS',
          accountId: firstAccount?.id,
          creditCardId: defaultCardId ?? null,
          categoryId: null,
          date: todayInput(),
        },
  });
  const pending = transaction?.status === 'pending_review';
  const save = useApiMutation(
    ({ date, ...v }: Output) => {
      // Guardar un pendiente lo confirma, salvo que se haya elegido otro estado a mano.
      const status = pending && !form.getFieldState('status').isDirty ? 'confirmed' : v.status;
      // Solo un egreso sin tarjeta puede ser transferencia a una cuenta propia.
      const destinationCbu = income || v.creditCardId ? null : v.destinationCbu;
      const body = { ...v, status, occurredAt: fromDateInput(date), destinationCbu };
      return transaction
        ? api(`/transactions/${transaction.id}`, { method: 'PATCH', body })
        : api('/transactions', { method: 'POST', body });
    },
    REFRESH,
    pending
      ? 'Movimiento confirmado'
      : transaction
        ? 'Movimiento actualizado'
        : 'Movimiento guardado',
  );
  const remove = useApiMutation(
    () => api(`/transactions/${transaction!.id}`, { method: 'DELETE' }),
    REFRESH,
    'Movimiento borrado',
  );

  const [type, accountId, creditCardId] = useWatch({
    control: form.control,
    name: ['type', 'accountId', 'creditCardId'],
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
  const income = type === 'income';
  // Errores de campos sin mensaje visible: sin esto, Guardar no hace nada y no se entiende por qué.
  const shownErrors = [
    'amount',
    'description',
    'date',
    'accountId',
    'categoryId',
    'creditCardId',
    'status',
    'destinationCbu',
  ];
  const hiddenErrors = Object.keys(errors).filter((k) => !shownErrors.includes(k));

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      {pending && (
        <p className="rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          {transaction?.source === 'email' ? 'Llegó de un aviso del banco. ' : ''}Revisá los datos y
          confirmalo para que cuente en tus totales.
        </p>
      )}
      <Controller
        control={form.control}
        name="type"
        render={({ field }) => (
          <ToggleGroup
            type="single"
            variant="outline"
            className="w-full"
            value={field.value}
            onValueChange={(v) => v && field.onChange(v)}
            aria-label="Tipo de movimiento"
          >
            <ToggleGroupItem
              value="expense"
              className="flex-1 data-[state=on]:border-negative data-[state=on]:bg-negative/10 data-[state=on]:text-negative"
            >
              Gasto
            </ToggleGroupItem>
            <ToggleGroupItem
              value="income"
              className="flex-1 data-[state=on]:border-positive data-[state=on]:bg-positive/10 data-[state=on]:text-positive"
            >
              Ingreso
            </ToggleGroupItem>
          </ToggleGroup>
        )}
      />

      {/* grid-cols con mínimo 0: sin esto, el monto ensancha la columna y se sale del diálogo. */}
      <div className="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-2">
        <Label htmlFor={amountId}>Monto</Label>
        <div
          className={cn(
            'flex items-center gap-2 rounded-lg border bg-muted/40 px-3 focus-within:ring-2 focus-within:ring-ring/50',
            errors.amount && 'border-destructive',
          )}
        >
          <Controller
            control={form.control}
            name="currency"
            render={({ field }) => (
              <select
                aria-label="Moneda"
                value={field.value}
                onChange={field.onChange}
                disabled={!creditCardId}
                className="bg-transparent py-2 text-sm font-medium text-muted-foreground outline-none disabled:opacity-100"
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            )}
          />
          <input
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            placeholder="0,00"
            aria-invalid={!!errors.amount}
            aria-describedby={errors.amount ? `${amountId}-error` : undefined}
            className={cn(
              'w-full min-w-0 flex-1 bg-transparent py-3 text-3xl font-semibold tabular-nums outline-none placeholder:text-muted-foreground/50',
              income ? 'text-positive' : 'text-negative',
            )}
            {...withAmountFormat(form.register('amount', { setValueAs: normalizeAmount }))}
          />
        </div>
        {errors.amount && (
          <p id={`${amountId}-error`} className="text-sm text-destructive">
            {errors.amount.message}
          </p>
        )}
      </div>

      <FormField
        label="Descripción"
        placeholder={income ? 'Sueldo de noviembre' : 'Supermercado Coto'}
        error={errors.description?.message}
        {...form.register('description')}
      />

      <div className="grid items-start gap-4 sm:grid-cols-2">
        <FormField
          label="Fecha"
          type="date"
          error={errors.date?.message}
          {...form.register('date')}
        />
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
              error={errors.categoryId?.message}
            />
          )}
        />
        <Controller
          control={form.control}
          name="accountId"
          render={({ field }) => (
            <SelectField
              label="Cuenta"
              value={field.value}
              onChange={field.onChange}
              placeholder="Elegí una cuenta"
              options={accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }))}
              error={errors.accountId?.message}
            />
          )}
        />
        {/* Al lado de la cuenta: el CBU elige la cuenta destino de la transferencia. */}
        {!transaction && !income && !creditCardId && (
          <div className="grid content-start gap-2">
            <FormField
              label="CBU de destino (opcional)"
              placeholder="22 números"
              inputMode="numeric"
              error={errors.destinationCbu?.message}
              {...form.register('destinationCbu', {
                setValueAs: (v: string | null) => v?.trim() || null,
              })}
            />
            <p className="text-xs text-muted-foreground">
              Si es el CBU de otra de tus cuentas en la misma moneda, es una transferencia: también
              entra en esa cuenta y no suma en estadísticas.
            </p>
          </div>
        )}
        {/* Los consumos con tarjeta se cargan desde la pantalla de la tarjeta, no desde una cuenta. */}
        {(transaction?.creditCardId || defaultCardId) && (
          <Controller
            control={form.control}
            name="creditCardId"
            render={({ field }) => (
              <SelectField
                label="Tarjeta"
                value={field.value}
                onChange={field.onChange}
                emptyLabel={accountCards.length ? 'Sin tarjeta' : 'La cuenta no tiene tarjetas'}
                options={accountCards.map((c) => ({ value: c.id, label: c.name }))}
                disabled={accountCards.length === 0}
                error={errors.creditCardId?.message}
              />
            )}
          />
        )}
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
                error={errors.status?.message}
              />
            )}
          />
        )}
      </div>

      <Controller
        control={form.control}
        name="excludeFromStats"
        render={({ field }) => (
          <div className="flex items-start gap-2">
            <Checkbox
              id="exclude-transaction"
              checked={field.value === true}
              onCheckedChange={(v) => field.onChange(v === true)}
              className="mt-0.5"
            />
            <div className="grid gap-0.5">
              <Label htmlFor="exclude-transaction">Excluir de las estadísticas</Label>
              <p className="text-xs text-muted-foreground">
                Para movimientos entre tus cuentas o que no son gasto real.
              </p>
            </div>
          </div>
        )}
      />

      {hiddenErrors.length > 0 && (
        <p className="text-sm text-destructive">
          No se pudo guardar: {errors[hiddenErrors[0] as keyof Values]?.message}
        </p>
      )}
      <FormError error={save.error} />
      <FormActions
        pending={save.isPending}
        submitLabel={pending ? 'Confirmar' : 'Guardar'}
        extra={
          transaction && (
            <Button
              type="button"
              variant="ghost"
              className="text-destructive hover:text-destructive"
              onClick={() => setConfirmDelete(true)}
            >
              <Trash2 /> Borrar
            </Button>
          )
        }
      />
      {transaction && (
        <ConfirmDialog
          open={confirmDelete}
          onOpenChange={setConfirmDelete}
          title="¿Borrar este movimiento?"
          description={transaction.description}
          onConfirm={() => remove.mutateAsync(undefined).then(onDone)}
        />
      )}
      {transaction?.type === 'expense' && (
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          onClick={() =>
            openDialog({ kind: 'recurring-expense', draft: draftFromTransaction(transaction) })
          }
        >
          <RefreshCw /> Hacer recurrente
        </Button>
      )}
      {/* Origen al final: el mail del banco es información secundaria, no parte de la carga. */}
      {transaction && (
        <section className="grid gap-2 border-t pt-4">
          <h3 className="text-xs font-medium text-muted-foreground">Origen</h3>
          <TransactionOrigin transaction={transaction} />
        </section>
      )}
    </form>
  );
}
