import { zodResolver } from '@hookform/resolvers/zod';
import {
  type RecurringOccurrence,
  registerRecurringPaymentSchema,
  type RecurringPaymentSuggestion,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { Money } from '@/components/money';
import { Button } from '@/components/ui/button';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { formatDate, normalizeAmount, withAmountFormat } from '@/lib/format';
import { recurringSuggestionsQuery, useApiMutation } from '@/lib/queries';

type Values = z.input<typeof registerRecurringPaymentSchema>;
type Output = z.output<typeof registerRecurringPaymentSchema>;

const REFRESH = [['recurring-expenses'], ['transactions'], ['balances'], ['dashboard']];

const MATCH_LABEL: Record<RecurringPaymentSuggestion['matchedBy'], string> = {
  both: 'Monto y texto parecidos',
  text: 'Texto parecido',
  amount: 'Monto parecido',
};

const today = () => new Date().toLocaleDateString('en-CA');

/**
 * Pagar con otro monto o fecha: crea el movimiento con los datos que elijas.
 * Vincular: usa un movimiento que ya existe en la cuenta, de los sugeridos.
 */
export function RecurringPaymentForm({
  occurrence,
  mode,
  onDone,
}: {
  occurrence: RecurringOccurrence;
  mode: 'create' | 'link';
  onDone: () => void;
}) {
  return mode === 'create' ? (
    <CreatePayment occurrence={occurrence} onDone={onDone} />
  ) : (
    <LinkPayment occurrence={occurrence} onDone={onDone} />
  );
}

function CreatePayment({
  occurrence,
  onDone,
}: {
  occurrence: RecurringOccurrence;
  onDone: () => void;
}) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(registerRecurringPaymentSchema),
    defaultValues: { amount: occurrence.amount, occurredAt: today() },
  });
  const pay = useApiMutation(
    (body: Output) =>
      api(`/recurring-expenses/occurrences/${occurrence.id}/payment`, { method: 'POST', body }),
    REFRESH,
    'Pago registrado',
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => pay.mutate(v, { onSuccess: onDone }))}
    >
      <p className="text-sm text-muted-foreground">
        Se crea un gasto confirmado en la cuenta del gasto recurrente.
      </p>
      <div className="grid grid-cols-2 gap-4">
        <FormField
          label="Monto pagado"
          inputMode="decimal"
          error={errors.amount?.message}
          {...withAmountFormat(form.register('amount', { setValueAs: normalizeAmount }))}
        />
        <FormField
          type="date"
          label="Fecha"
          error={errors.occurredAt?.message}
          {...form.register('occurredAt')}
        />
      </div>
      <FormError error={pay.error} />
      <FormActions pending={pay.isPending} submitLabel="Crear movimiento" />
    </form>
  );
}

function LinkPayment({
  occurrence,
  onDone,
}: {
  occurrence: RecurringOccurrence;
  onDone: () => void;
}) {
  const { data: suggestions = [], isPending } = useQuery(recurringSuggestionsQuery(occurrence.id));
  const link = useApiMutation(
    (transactionId: string) =>
      api(`/recurring-expenses/occurrences/${occurrence.id}/link`, {
        method: 'POST',
        body: { transactionId },
      }),
    REFRESH,
    'Movimiento vinculado',
  );

  return (
    <div className="grid gap-4">
      <p className="text-sm text-muted-foreground">
        Elegí el movimiento que ya registraste de esta cuenta. No se crea nada nuevo.
      </p>
      {isPending ? (
        <p className="text-sm text-muted-foreground">Buscando…</p>
      ) : suggestions.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
          No hay movimientos de esta cuenta este mes que coincidan.
        </p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {suggestions.map((s) => (
            <li key={s.transactionId} className="flex items-center gap-3 px-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm">{s.description}</p>
                <p className="text-xs text-muted-foreground">
                  {formatDate(`${s.occurredAt}T12:00:00-03:00`)} · {MATCH_LABEL[s.matchedBy]}
                </p>
              </div>
              <Money amount={s.amount} currency={s.currency} className="text-sm" />
              <Button
                size="sm"
                variant="outline"
                disabled={link.isPending}
                onClick={() => link.mutate(s.transactionId, { onSuccess: onDone })}
              >
                Vincular
              </Button>
            </li>
          ))}
        </ul>
      )}
      <FormError error={link.error} />
    </div>
  );
}
