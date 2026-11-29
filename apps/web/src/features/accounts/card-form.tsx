import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  CARD_BRANDS,
  CARD_LEVELS,
  type CreditCard,
  createCreditCardSchema,
  LABELS,
} from '@monetro/shared';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormError } from '@/features/auth/auth-card';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { normalizeAmount } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

type Values = z.input<typeof createCreditCardSchema>;
const emptyToNull = (v: unknown) => (v === '' ? null : normalizeAmount(v));

export function CardForm({
  card,
  accounts,
  onDone,
}: {
  card?: CreditCard;
  accounts: Account[];
  onDone: () => void;
}) {
  const form = useForm<Values, unknown, z.output<typeof createCreditCardSchema>>({
    resolver: zodResolver(createCreditCardSchema),
    defaultValues: card
      ? { ...card, limit: card.limit === null ? null : String(Number(card.limit)) }
      : { accountId: accounts[0]?.id, brand: 'visa', level: 'classic' },
  });
  const save = useApiMutation(
    (body: z.output<typeof createCreditCardSchema>) =>
      card
        ? api(`/credit-cards/${card.id}`, { method: 'PATCH', body })
        : api('/credit-cards', { method: 'POST', body }),
    [['credit-cards']],
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-4"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <Controller
        control={form.control}
        name="accountId"
        render={({ field }) => (
          <SelectField
            label="Cuenta que la paga"
            value={field.value}
            onChange={field.onChange}
            placeholder="Elegí una cuenta"
            options={accounts.map((a) => ({ value: a.id, label: a.name }))}
            error={errors.accountId?.message}
          />
        )}
      />
      <FormField
        label="Nombre"
        placeholder="Visa Santander"
        error={errors.name?.message}
        {...form.register('name')}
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
      </div>
      <div className="grid grid-cols-2 gap-4">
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
          {...form.register('limit', { setValueAs: emptyToNull })}
        />
      </div>
      <FormError error={save.error} />
      <Button type="submit" disabled={save.isPending}>
        {save.isPending ? 'Guardando…' : 'Guardar'}
      </Button>
    </form>
  );
}
