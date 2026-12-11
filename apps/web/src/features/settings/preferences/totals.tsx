import {
  EQUIVALENT_CURRENCIES,
  type EquivalentCurrency,
  LABELS,
  type UpdateUserSettingsInput,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { SelectField } from '@/components/select-field';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { dollarRateQuery, settingsQuery, useApiMutation } from '@/lib/queries';

/** Cuentas de ejemplo de la vista previa de los totales. */
const SAMPLE_PESOS = 1_000_000;
const SAMPLE_DOLLARS = 500;
const SAMPLE_INVESTED = 500_000;

/**
 * Opción "Totales de cuentas": en Cuentas, cada moneda tiene su total sin convertir. Si se elige una
 * moneda, se suma una card con todo convertido a ella. La vista previa usa cuentas de ejemplo.
 */
export function TotalsPreference() {
  const { data: settings } = useQuery(settingsQuery);
  const { data: dollar } = useQuery(dollarRateQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );
  const equivalent = settings?.equivalentCurrency ?? null;
  const rate = dollar?.sell ? Number(dollar.sell) : null;

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Totales de cuentas</h3>
        <p className="text-sm text-muted-foreground">
          En Cuentas, el total de cada moneda se muestra por separado, sin convertir: uno en pesos y
          otro en dólares. Si elegís una moneda, se suma debajo una franja con todo convertido a
          ella con la cotización de hoy.
        </p>
      </div>

      <div className="max-w-xs">
        <SelectField
          label="Moneda del equivalente"
          value={equivalent}
          emptyLabel="Sin equivalente"
          disabled={!settings || save.isPending}
          options={EQUIVALENT_CURRENCIES.map((c) => ({ value: c, label: LABELS.currency[c] }))}
          onChange={(value) =>
            save.mutate({ equivalentCurrency: value as EquivalentCurrency | null })
          }
        />
      </div>

      <section className="grid gap-3 border-t pt-6">
        <div className="grid gap-1">
          <h4 className="text-sm font-medium">Vista previa</h4>
          <p className="text-xs text-muted-foreground">
            Con una cuenta de ejemplo de {formatMoney(String(SAMPLE_PESOS), 'ARS')}, un plazo fijo
            de {formatMoney(String(SAMPLE_INVESTED), 'ARS')} y otra cuenta de{' '}
            {formatMoney(String(SAMPLE_DOLLARS), 'USD')}.
          </p>
        </div>
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-border">
          <div className="grid divide-y divide-border sm:grid-cols-2 sm:divide-x sm:divide-y-0">
            <PreviewTotal
              title="Pesos"
              code="ARS"
              total={formatMoney(String(SAMPLE_PESOS + SAMPLE_INVESTED), 'ARS')}
              available={formatMoney(String(SAMPLE_PESOS), 'ARS')}
            />
            <PreviewTotal
              title="Dólares"
              code="USD"
              total={formatMoney(String(SAMPLE_DOLLARS), 'USD')}
              available={formatMoney(String(SAMPLE_DOLLARS), 'USD')}
            />
          </div>
          {equivalent === 'USD' && (
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-dashed border-primary/40 bg-primary/10 px-5 py-2.5">
              <span className="text-sm font-medium text-primary">≈ Todo en dólares</span>
              <span className="flex items-baseline gap-3 tabular-nums">
                <span className="text-base font-semibold text-primary">
                  {rate
                    ? formatMoney(
                        String((SAMPLE_PESOS + SAMPLE_INVESTED) / rate + SAMPLE_DOLLARS),
                        'USD',
                      )
                    : '—'}
                </span>
                {rate && (
                  <span className="text-xs text-muted-foreground">
                    Disp. {formatMoney(String(SAMPLE_PESOS / rate + SAMPLE_DOLLARS), 'USD')}
                  </span>
                )}
              </span>
            </div>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          {equivalent
            ? 'Es indicativo: usa la cotización de hoy, no la de cada fecha.'
            : 'Sin equivalente, solo se muestran los totales de cada moneda.'}
        </p>
      </section>
    </div>
  );
}

function PreviewTotal({
  title,
  code,
  total,
  available,
}: {
  title: string;
  code: string;
  total: string;
  available: string;
}) {
  return (
    <div className="grid gap-1 px-5 py-4">
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted-foreground">{title}</span>
        <span className="rounded-md bg-background px-1.5 py-0.5 text-xs font-medium ring-1 ring-border">
          {code}
        </span>
      </div>
      <span className="mt-1 text-xs text-muted-foreground">Con inversiones</span>
      <span className="text-xl font-semibold tabular-nums">{total}</span>
      <span className="text-xs text-muted-foreground tabular-nums">Disp. {available}</span>
    </div>
  );
}
