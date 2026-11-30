import { zodResolver } from '@hookform/resolvers/zod';
import { type Account, CURRENCIES, createAccountSchema, LABELS } from '@monetro/shared';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EmojiPicker } from '@/components/emoji-picker';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { normalizeAmount } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

type Values = z.input<typeof createAccountSchema>;
type Output = z.output<typeof createAccountSchema>;

export function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(createAccountSchema),
    defaultValues: account
      ? { ...account, initialBalance: String(Number(account.initialBalance)) }
      : { emoji: '🏦', currency: 'ARS', initialBalance: '0', excludeFromStats: false, cbu: null },
  });
  const save = useApiMutation(
    ({ currency, ...rest }: Output) =>
      account
        ? api(`/accounts/${account.id}`, { method: 'PATCH', body: rest })
        : api('/accounts', { method: 'POST', body: { currency, ...rest } }),
    [['accounts'], ['balances']],
    account ? 'Cuenta actualizada' : 'Cuenta creada',
  );
  const { errors } = form.formState;

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <div className="flex items-end gap-3">
        <Controller
          control={form.control}
          name="emoji"
          render={({ field }) => (
            <EmojiPicker
              label="Ícono de la cuenta"
              value={field.value ?? '🏦'}
              onChange={field.onChange}
            />
          )}
        />
        <div className="flex-1">
          <FormField
            label="Nombre"
            placeholder="Santander pesos"
            error={errors.name?.message}
            {...form.register('name')}
          />
        </div>
      </div>

      <div className="grid gap-2">
        <Label id="currency-label">Moneda</Label>
        <Controller
          control={form.control}
          name="currency"
          render={({ field }) => (
            <ToggleGroup
              type="single"
              variant="outline"
              className="w-full"
              aria-labelledby="currency-label"
              value={field.value}
              onValueChange={(v) => v && field.onChange(v)}
              disabled={!!account}
            >
              {CURRENCIES.map((c) => (
                <ToggleGroupItem
                  key={c}
                  value={c}
                  className="flex-1 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
                >
                  {LABELS.currency[c]} ({c})
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          )}
        />
        {account && (
          <p className="text-xs text-muted-foreground">
            La moneda no se puede cambiar porque los movimientos ya están en esa moneda.
          </p>
        )}
      </div>

      <FormField
        label="Saldo inicial"
        inputMode="decimal"
        error={errors.initialBalance?.message}
        {...form.register('initialBalance', { setValueAs: normalizeAmount })}
      />

      <div className="grid gap-2">
        <FormField
          label="CBU (opcional)"
          placeholder="22 números"
          inputMode="numeric"
          error={errors.cbu?.message}
          {...form.register('cbu', { setValueAs: (v: string | null) => v?.trim() || null })}
        />
        <p className="text-xs text-muted-foreground">
          Una transferencia a este CBU, desde otra de tus cuentas, es transferencia entre cuentas: no
          suma en estadísticas.
        </p>
      </div>

      <Controller
        control={form.control}
        name="excludeFromStats"
        render={({ field }) => (
          <div className="flex items-start gap-2">
            <Checkbox
              id="exclude-account"
              checked={field.value}
              onCheckedChange={(v) => field.onChange(v === true)}
              className="mt-0.5"
            />
            <div className="grid gap-0.5">
              <Label htmlFor="exclude-account">Excluir de las estadísticas</Label>
              <p className="text-xs text-muted-foreground">
                Sus movimientos no cuentan en los totales del dashboard.
              </p>
            </div>
          </div>
        )}
      />

      <FormError error={save.error} />
      <FormActions pending={save.isPending} submitLabel={account ? 'Guardar' : 'Crear cuenta'} />
    </form>
  );
}
