import { zodResolver } from '@hookform/resolvers/zod';
import {
  type Account,
  CURRENCIES,
  createAccountWithFixedDepositSchema,
  LABELS,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { Controller, type FieldErrors, type Resolver, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { cn } from 'cn';
import { BankLogo } from '@/components/bank-logo';
import { EmojiPicker } from '@/components/emoji-picker';
import { SelectField } from '@/components/select-field';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { amountInput, normalizeAmount, withAmountFormat } from '@/lib/format';
import { banksQuery, useApiMutation } from '@/lib/queries';

const NEW_BANK = '__nuevo__';
/** MVP: solo se pueden crear cuentas en pesos. El resto del catálogo se muestra como próximamente. */
const AVAILABLE_CURRENCIES: readonly string[] = ['ARS'];

type Values = z.input<typeof createAccountWithFixedDepositSchema>;
type Output = z.output<typeof createAccountWithFixedDepositSchema>;

/** Fecha de hoy más `n` días, como YYYY-MM-DD (hora local, igual que el alta de plazos fijos). */
const daysFromToday = (n: number) => {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('en-CA');
};

/**
 * El banco es obligatorio salvo que se cree uno propio (eso se valida aparte). Va en el mismo resolver
 * que el resto, así su error aparece junto con los demás y no recién cuando los otros campos están bien.
 */
function withBankRequired(
  base: Resolver<Values, unknown, Output>,
  creating: { current: boolean },
): Resolver<Values, unknown, Output> {
  return async (values, context, options) => {
    const result = await base(values, context, options);
    if (creating.current || values.bankId) return result;
    const errors: FieldErrors<Values> = {
      ...result.errors,
      bankId: { type: 'required', message: 'Elegí un banco' },
    };
    return { values: {}, errors };
  };
}

const emptyDeposit = () => ({
  principal: '',
  tna: '',
  startDate: daysFromToday(0),
  maturityDate: daysFromToday(30),
});

export function AccountForm({ account, onDone }: { account?: Account; onDone: () => void }) {
  const creatingRef = useRef(false);
  const form = useForm<Values, unknown, Output>({
    resolver: withBankRequired(zodResolver(createAccountWithFixedDepositSchema), creatingRef),
    defaultValues: account
      ? { ...account, initialBalance: amountInput(account.initialBalance), fixedDeposit: null }
      : {
          alias: null,
          emoji: '🏦',
          initialBalance: '0',
          excludeFromStats: false,
          cbu: null,
          bankId: null,
          fixedDeposit: null,
        },
  });
  const save = useApiMutation(
    (v: Output) => {
      if (account) {
        // La moneda y el plazo fijo no se editan desde acá: el PATCH solo lleva los datos de la cuenta.
        const { currency: _currency, fixedDeposit: _deposit, ...rest } = v;
        return api(`/accounts/${account.id}`, { method: 'PATCH', body: rest });
      }
      return api('/fixed-deposits/with-account', { method: 'POST', body: v });
    },
    [['accounts'], ['balances'], ['fixed-deposits'], ['transactions'], ['dashboard']],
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
  const withDeposit = useWatch({ control: form.control, name: 'fixedDeposit' }) != null;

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

      <FormField
        label="Alias (opcional)"
        placeholder="La del sueldo"
        error={errors.alias?.message}
        {...form.register('alias', {
          setValueAs: (v: string | null | undefined) => v?.trim() || null,
        })}
      />

      <div
        className={cn(
          'grid min-w-0 gap-3 rounded-lg border bg-muted/30 p-3',
          errors.currency && 'border-destructive/50',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <Label id="currency-label">Moneda principal</Label>
          {!account && <span className="text-xs text-muted-foreground">Obligatoria</span>}
        </div>
        <Controller
          control={form.control}
          name="currency"
          render={({ field }) => (
            <ToggleGroup
              type="single"
              variant="outline"
              className="w-full"
              aria-labelledby="currency-label"
              aria-invalid={!!errors.currency}
              value={field.value ?? ''}
              onValueChange={(v) => v && field.onChange(v)}
              disabled={!!account}
            >
              {CURRENCIES.map((c) => {
                const available = AVAILABLE_CURRENCIES.includes(c);
                return (
                  <ToggleGroupItem
                    key={c}
                    value={c}
                    disabled={!available && field.value !== c}
                    className="flex h-auto min-w-0 flex-1 flex-col gap-0.5 py-2 data-[state=on]:border-primary data-[state=on]:bg-primary/10 data-[state=on]:text-primary"
                  >
                    <span className="font-medium">
                      {LABELS.currency[c]} ({c})
                    </span>
                    {!available && (
                      <span className="text-[11px] font-normal text-muted-foreground">
                        Próximamente
                      </span>
                    )}
                  </ToggleGroupItem>
                );
              })}
            </ToggleGroup>
          )}
        />
        {errors.currency ? (
          <p role="alert" className="text-sm leading-snug text-destructive">
            {errors.currency.message}
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            {account
              ? 'La moneda no se puede cambiar porque los movimientos ya están en esa moneda.'
              : 'Todos los movimientos de la cuenta van en esta moneda.'}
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
              creatingRef.current = isNew;
              setBankError(null);
              field.onChange(isNew ? null : v);
            }}
            placeholder="Elegí un banco"
            options={[
              ...banks.map((b) => ({
                value: b.id,
                label: (
                  <span className="flex min-w-0 items-center gap-2">
                    <BankLogo slug={b.slug} name={b.name} />
                    <span className="truncate">
                      {b.name}
                      {b.status === 'proximamente' ? ' (próximamente)' : ''}
                    </span>
                  </span>
                ),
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
          onChange={(e) => {
            setBankName(e.target.value);
            setBankError(null);
          }}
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

      {!account && (
        <div className="grid gap-4 rounded-xl p-4 ring-1 ring-foreground/[0.08]">
          <div className="flex items-start justify-between gap-4">
            <div className="grid gap-0.5">
              <Label htmlFor="with-deposit">Agregar plazo fijo</Label>
              <p className="text-xs text-muted-foreground">
                Se coloca desde esta cuenta: el monto sale de su saldo inicial.
              </p>
            </div>
            <Switch
              id="with-deposit"
              checked={withDeposit}
              onCheckedChange={(on) =>
                form.setValue('fixedDeposit', on ? emptyDeposit() : null, { shouldValidate: false })
              }
            />
          </div>
          {withDeposit && (
            <div className="grid gap-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  label="Monto colocado"
                  inputMode="decimal"
                  error={errors.fixedDeposit?.principal?.message}
                  {...withAmountFormat(
                    form.register('fixedDeposit.principal', { setValueAs: normalizeAmount }),
                  )}
                />
                <FormField
                  label="TNA (%)"
                  inputMode="decimal"
                  placeholder="25"
                  error={errors.fixedDeposit?.tna?.message}
                  {...form.register('fixedDeposit.tna', { setValueAs: normalizeAmount })}
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  type="date"
                  label="Fecha de inicio"
                  error={errors.fixedDeposit?.startDate?.message}
                  {...form.register('fixedDeposit.startDate')}
                />
                <FormField
                  type="date"
                  label="Vencimiento"
                  error={errors.fixedDeposit?.maturityDate?.message}
                  {...form.register('fixedDeposit.maturityDate')}
                />
              </div>
            </div>
          )}
        </div>
      )}

      <FormError error={save.error} />
      <FormActions pending={save.isPending} submitLabel={account ? 'Guardar' : 'Crear cuenta'} />
    </form>
  );
}
