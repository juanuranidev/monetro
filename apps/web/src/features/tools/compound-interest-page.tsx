import {
  CURRENCIES,
  type Currency,
  type CompoundInterestSimulation,
  daysBetweenDates,
  simulateCompoundInterestSchema,
} from '@monetro/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { TrendingUp } from '@/components/icons';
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
import { PageTutorial } from '@/features/tutorial/page-tutorial';
import { CompoundDetails, CompoundKpis } from './compound-results';

type Values = {
  currency: Currency;
  principal: string;
  tna: string;
  timesPerYear: number;
  months: number;
  startDate: string;
};

const DEFAULTS: Values = {
  currency: 'ARS',
  principal: '',
  tna: '',
  timesPerYear: 12,
  months: 12,
  startDate: todayInput(),
};

/** Pantalla de la calculadora de interés compuesto. El cálculo es de la API y se pide al cambiar un dato válido. */
export function CompoundInterestPage() {
  return (
    <>
      <PageTutorial tutorial="interes-compuesto" />
      <PageHeader
        title="Calculadora de interés compuesto"
        description="Simulaciones que no guardan nada: cambiá los datos y se recalcula."
      />
      <CompoundInterestCalculator />
    </>
  );
}

function CompoundInterestCalculator() {
  const { data: deposits = [] } = useQuery(fixedDepositsQuery);
  const [sourceId, setSourceId] = useState<string | null>(null);
  const form = useForm<Values>({ defaultValues: DEFAULTS });
  const { dirtyFields } = form.formState;

  // Se valida en cada cambio: con datos inválidos no se pide nada a la API. Los errores solo se
  // muestran en los campos que el usuario tocó.
  const values = useWatch({ control: form.control }) as Values;
  const { input, errors } = useMemo(() => {
    const parsed = simulateCompoundInterestSchema.safeParse({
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
    queryKey: ['tools', 'compound-interest', input],
    queryFn: () =>
      api<CompoundInterestSimulation>('/tools/compound-interest', {
        method: 'POST',
        body: input,
      }),
    enabled: input !== null,
    placeholderData: keepPreviousData,
  });

  // Partir de un plazo fijo cargado: copia moneda, capital, TNA e inicio. El plazo se pasa a meses y
  // la frecuencia a veces por año (un plazo de 30 días equivale a 12 veces por año).
  const applyDeposit = (id: string | null) => {
    setSourceId(id);
    const deposit = deposits.find((d) => d.id === id);
    if (!deposit) return;
    const days = Math.max(1, daysBetweenDates(deposit.startDate, deposit.maturityDate));
    const opts = { shouldDirty: true };
    form.setValue('currency', deposit.currency, opts);
    form.setValue('principal', amountInput(deposit.principal), opts);
    form.setValue('tna', amountInput(deposit.tna), opts);
    form.setValue('startDate', deposit.startDate, opts);
    form.setValue('months', Math.max(1, Math.round((days / 365) * 12)), opts);
    form.setValue('timesPerYear', Math.min(365, Math.max(1, Math.round(365 / days))), opts);
  };

  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card data-tutorial="compound-form" className="h-fit">
          <CardHeader>
            <CardTitle>Datos de la simulación</CardTitle>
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
                placeholder="Ej.: 1.000.000"
                error={fieldError('principal')}
                {...withAmountFormat(form.register('principal', { setValueAs: normalizeAmount }))}
              />
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  label="TNA (%)"
                  inputMode="decimal"
                  placeholder="Ej.: 37"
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
                  label="Veces por año"
                  error={fieldError('timesPerYear')}
                  {...form.register('timesPerYear', { valueAsNumber: true })}
                />
                <FormField
                  type="number"
                  min={1}
                  label="Plazo (meses)"
                  error={fieldError('months')}
                  {...form.register('months', { valueAsNumber: true })}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Veces por año: 1 anual · 4 trimestral · 12 mensual · 365 diaria. En cada una, el
                interés se suma al capital y genera interés desde ahí.
              </p>
            </form>
          </CardContent>
        </Card>

        <div data-tutorial="compound-results" className="grid min-w-0 gap-6">
          {input ? (
            <>
              <FormError error={simulation.error} />
              {simulation.data ? (
                <CompoundKpis simulation={simulation.data} />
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
              icon={<TrendingUp />}
              title="Cargá el capital, la TNA y el plazo"
              description="Con la frecuencia de reinversión se calcula el valor final, la tasa efectiva anual y los cortes mes a mes."
            />
          )}
        </div>
      </div>
      {simulation.data && (
        <div className="mt-6">
          <CompoundDetails simulation={simulation.data} />
        </div>
      )}
    </>
  );
}
