import { zodResolver } from '@hookform/resolvers/zod';
import { type Account, CURRENCIES, createAccountSchema, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { EmojiPicker } from '@/components/emoji-picker';
import { SelectField } from '@/components/select-field';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { amountInput, normalizeAmount, withAmountFormat } from '@/lib/format';
import { banksQuery, useApiMutation } from '@/lib/queries';

const NEW_BANK = '__nuevo__';

type Values = z.input<typeof createAccountSchema>;
type Output = z.output<typeof createAccountSchema>;

export function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(createAccountSchema),
    defaultValues: account
      ? { ...account, initialBalance: amountInput(account.initialBalance) }
      : {
          emoji: '🏦',
          currency: 'ARS',
          initialBalance: '0',
          excludeFromStats: false,
          cbu: null,
          bankId: null,
        },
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
  const { data: banks = [] } = useQuery(banksQuery);
  const [creatingBank, setCreatingBank] = useState(false);
  const [bankName, setBankName] = useState('');
  const [bankError, setBankError] = useState<string | null>(null);
  const createBank = useApiMutation(
    (name: string) => api<{ id: string }>('/banks', { method: 'POST', body: { name } }),
    [['banks']],
  );

  const submit = form.handleSubmit(async (v) => {
    let bankId = v.bankId;
    if (creatingBank) {
      if (!bankName.trim()) return setBankError('Ingresá el nombre del banco');
      bankId = (await createBank.mutateAsync(bankName.trim())).id;
    }
    if (!bankId) return form.setError('bankId', { message: 'Elegí un banco' });
    save.mutate({ ...v, bankId }, { onSuccess: onDone });
  });

  return (
    <form className="grid gap-5" noValidate onSubmit={submit}>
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

      <Controller
        control={form.control}
        name="bankId"
        render={({ field }) => (
          <SelectField
            label="Banco"
            value={creatingBank ? NEW_BANK : field.value}
            onChange={(v) => {
              const isNew = v === NEW_BANK;
              setCreatingBank(isNew);
              setBankError(null);
              field.onChange(isNew ? null : v);
            }}
            placeholder="Elegí un banco"
            options={[
              ...banks.map((b) => ({
                value: b.id,
                label: `${b.emoji} ${b.name}${b.status === 'proximamente' ? ' (próximamente)' : ''}`,
              })),
              { value: NEW_BANK, label: '+ Banco propio…' },
            ]}
            error={errors.bankId?.message}
          />
        )}
      />
      {creatingBank && (
        <FormField
          label="Nombre del banco"
          placeholder="Mi banco"
          error={bankError ?? undefined}
          value={bankName}
          onChange={(e) => setBankName(e.target.value)}
        />
      )}

      <FormField
        label="Saldo inicial"
        inputMode="decimal"
        error={errors.initialBalance?.message}
        {...withAmountFormat(form.register('initialBalance', { setValueAs: normalizeAmount }))}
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
