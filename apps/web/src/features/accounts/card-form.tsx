import { zodResolver } from '@hookform/resolvers/zod';
import {
  CARD_BRANDS,
  CARD_LEVELS,
  type CreditCard,
  createCreditCardSchema,
  LABELS,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { amountInput, normalizeAmount, withAmountFormat } from '@/lib/format';
import { accountsQuery, useApiMutation } from '@/lib/queries';

type Values = z.input<typeof createCreditCardSchema>;
type Output = z.output<typeof createCreditCardSchema>;
const emptyToNull = (v: unknown) => (v === '' ? null : normalizeAmount(v));

export function CardForm({
  card,
  defaultAccountId,
  onDone,
}: {
  card?: CreditCard;
  defaultAccountId?: string;
  onDone: () => void;
}) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(createCreditCardSchema),
    defaultValues: card
      ? { ...card, limit: card.limit === null ? null : amountInput(card.limit) }
      : { accountId: defaultAccountId ?? accounts[0]?.id, brand: 'visa', level: 'classic' },
  });
  const save = useApiMutation(
    (body: Output) =>
      card
        ? api(`/credit-cards/${card.id}`, { method: 'PATCH', body })
        : api('/credit-cards', { method: 'POST', body }),
    [['credit-cards']],
    card ? 'Tarjeta actualizada' : 'Tarjeta creada',
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <FormField
        label="Nombre"
        placeholder="Visa Santander"
        error={errors.name?.message}
        {...form.register('name')}
      />
      <Controller
        control={form.control}
        name="accountId"
        render={({ field }) => (
          <SelectField
            label="Cuenta que paga el resumen"
            value={field.value}
            onChange={field.onChange}
            placeholder="Elegí una cuenta"
            options={accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }))}
            error={errors.accountId?.message}
          />
        )}
      />
      <div className="grid grid-cols-2 gap-4">
        <Controller
          control={form.control}
          name="brand"
          render={({ field }) => (
            <SelectField
              label="Marca"
              value={field.value}
              onChange={field.onChange}
              options={CARD_BRANDS.map((b) => ({ value: b, label: LABELS.cardBrand[b] }))}
              error={errors.brand?.message}
            />
          )}
        />
        <Controller
          control={form.control}
          name="level"
          render={({ field }) => (
            <SelectField
              label="Nivel"
              value={field.value}
              onChange={field.onChange}
              options={CARD_LEVELS.map((l) => ({ value: l, label: LABELS.cardLevel[l] }))}
              error={errors.level?.message}
            />
          )}
        />
        <FormField
          label="Últimos 4 números"
          inputMode="numeric"
          maxLength={4}
          placeholder="Opcional"
          error={errors.lastFour?.message}
          {...form.register('lastFour', { setValueAs: (v) => (v === '' ? null : v) })}
        />
        <FormField
          label="Límite"
          inputMode="decimal"
          placeholder="Opcional"
          error={errors.limit?.message}
          {...withAmountFormat(form.register('limit', { setValueAs: emptyToNull }))}
        />
      </div>
      <FormError error={save.error} />
      <FormActions pending={save.isPending} submitLabel={card ? 'Guardar' : 'Crear tarjeta'} />
    </form>
  );
}
