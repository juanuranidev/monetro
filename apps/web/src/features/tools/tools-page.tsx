import {
  CURRENCIES,
  type Currency,
  daysBetweenDates,
  type FixedDepositSimulation,
  simulateFixedDepositSchema,
} from '@monetro/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Calculator } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { EmptyState, PageHeader } from '@/components/page-header';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { amountInput, normalizeAmount, todayInput, withAmountFormat } from '@/lib/format';
import { fixedDepositsQuery } from '@/lib/queries';
import { SimulationResults } from './simulation-results';

type Values = {
  currency: Currency;
  principal: string;
  tna: string;
  termDays: number;
  termCount: number;
  startDate: string;
};

const DEFAULTS: Values = {
  currency: 'ARS',
  principal: '',
  tna: '',
  termDays: 30,
  termCount: 12,
  startDate: todayInput(),
};

/**
 * Herramientas: simulador de plazo fijo con reinversión. El cálculo es de la API y se pide cada vez
 * que cambia un dato válido. Se puede partir de un plazo fijo cargado, que llena los campos.
 */
export function ToolsPage() {
  return (
    <>
      <PageHeader
        title="Herramientas"
        description="Simulaciones que no guardan nada: cambiá los datos y se recalcula."
      />
      <FixedDepositSimulator />
    </>
  );
}

function FixedDepositSimulator() {
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const form = useForm<Values>({ defaultValues: DEFAULTS });
  const { dirtyFields } = form.formState;

  // Se valida en cada cambio: con datos inválidos no se pide nada a la API. Los errores solo se
  // muestran en los campos que el usuario tocó.
  const values = useWatch({ control: form.control }) as Values;
  const { input, errors } = useMemo(() => {
    const parsed = simulateFixedDepositSchema.safeParse({
      ...values,
      principal: normalizeAmount(values.principal ?? ''),
      tna: normalizeAmount(values.tna ?? ''),
    });
    const errors: Partial<Record<keyof Values, string>> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = issue.path[0] as keyof Values;
        errors[key] ??= issue.message;
      }
    }
    return { input: parsed.success ? parsed.data : null, errors };
  }, [values]);
  const fieldError = (name: keyof Values) => (dirtyFields[name] ? errors[name] : undefined);

  const simulation = useQuery({
    queryKey: ['tools', 'fixed-deposit-simulation', input],
    queryFn: () =>
      api<FixedDepositSimulation>('/tools/fixed-deposit-simulation', {
        method: 'POST',
        body: input,
      }),
    enabled: input !== null,
    placeholderData: keepPreviousData,
  });

  // Partir de un plazo fijo cargado: copia moneda, capital, TNA, inicio y días.
  const applyDeposit = (id: string | null) => {
    setSourceId(id);
    const deposit = deposits.find((d) => d.id === id);
    if (!deposit) return;
    const opts = { shouldDirty: true };
    form.setValue('currency', deposit.currency, opts);
    form.setValue('principal', amountInput(deposit.principal), opts);
    form.setValue('tna', amountInput(deposit.tna), opts);
    form.setValue('startDate', deposit.startDate, opts);
    form.setValue('termDays', daysBetweenDates(deposit.startDate, deposit.maturityDate), opts);
    form.setValue('termCount', 1, opts);
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>Plazo fijo con reinversión</CardTitle>
        </CardHeader>
        <CardContent>
          <form className="grid gap-5" noValidate>
            {deposits.length > 0 && (
              <SelectField
                label="Partir de un plazo fijo"
                value={sourceId}
                onChange={applyDeposit}
                emptyLabel="Cargar a mano"
                options={deposits.map((d) => ({
                  value: d.id,
                  label: `${d.label ?? 'Plazo fijo'} · ${d.bankName ?? d.accountName}`,
                }))}
              />
            )}
            <Controller
              control={form.control}
              name="currency"
              render={({ field }) => (
                <SelectField
                  label="Moneda"
                  value={field.value}
                  onChange={(v) => field.onChange(v ?? 'ARS')}
                  options={CURRENCIES.map((c) => ({ value: c, label: c }))}
                />
              )}
            />
            <FormField
              label="Capital"
              inputMode="decimal"
              placeholder="1000000"
              error={fieldError('principal')}
              {...withAmountFormat(form.register('principal', { setValueAs: normalizeAmount }))}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                label="TNA (%)"
                inputMode="decimal"
                placeholder="37"
                error={fieldError('tna')}
                {...form.register('tna', { setValueAs: normalizeAmount })}
              />
              <FormField
                type="date"
                label="Fecha de inicio"
                error={fieldError('startDate')}
                {...form.register('startDate')}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <FormField
                type="number"
                min={1}
                label="Días por plazo"
                error={fieldError('termDays')}
                {...form.register('termDays', { valueAsNumber: true })}
              />
              <FormField
                type="number"
                min={1}
                label="Cantidad de plazos"
                error={fieldError('termCount')}
                {...form.register('termCount', { valueAsNumber: true })}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              Interés simple: capital × TNA × días / 365. Al vencer, capital + interés se
              reinvierten en el plazo siguiente.
            </p>
          </form>
        </CardContent>
      </Card>

      <div className="grid min-w-0 gap-6">
        {input ? (
          <>
            <FormError error={simulation.error} />
            {simulation.data ? (
              <SimulationResults simulation={simulation.data} />
            ) : (
              <Card>
                <CardContent className="py-12 text-center text-sm text-muted-foreground">
                  Calculando…
                </CardContent>
              </Card>
            )}
          </>
        ) : (
          <EmptyState
            icon={<Calculator />}
            title="Cargá el capital y la TNA"
            description="Con esos datos y los días por plazo se calcula el valor final, los intereses y los cortes mes a mes."
          />
        )}
      </div>
    </div>
  );
}
