import { type UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { dollarRateQuery, settingsQuery, useApiMutation } from '@/lib/queries';
import { SAMPLE_ARS } from './sample';

/** Opción "Montos": el equivalente en dólares debajo de cada monto en pesos, con vista previa. */
export function MontosPreference() {
  const { data: settings } = useQuery(settingsQuery);
  const { data: dollar } = useQuery(dollarRateQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );
  const showUsd = !!settings?.showUsdEquivalent;
  const rate = dollar?.sell ? Number(dollar.sell) : null;

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Montos</h3>
        <p className="text-sm text-muted-foreground">
          Cómo se muestra cada monto en pesos en las listas de movimientos.
        </p>
      </div>

      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1.5">
          <Label htmlFor="show-usd-equivalent">Mostrar el equivalente en dólares</Label>
          <p className="text-sm text-muted-foreground">
            Debajo de cada monto en pesos se muestra su equivalente con la cotización del dólar de
            ese día. Si un día no tiene cotización cargada, la podés cargar desde el botón de
            opciones del movimiento: “Cargar dólar del día”.
          </p>
        </div>
        <Switch
          id="show-usd-equivalent"
          checked={showUsd}
          disabled={!settings || save.isPending}
          onCheckedChange={(checked) => save.mutate({ showUsdEquivalent: checked })}
        />
      </div>

      <section className="grid gap-3 border-t pt-6">
        <div className="grid gap-1">
          <h4 className="text-sm font-medium">Vista previa</h4>
          <p className="text-xs text-muted-foreground">
            Así se ve un movimiento de ejemplo con la opción elegida.
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/40 px-4 py-3">
          <div className="grid min-w-0 gap-0.5">
            <span className="truncate text-sm font-medium">Supermercado</span>
            <span className="text-xs text-muted-foreground">Sin categoría · Santander</span>
          </div>
          <div className="grid shrink-0 justify-items-end">
            <span className="text-sm font-medium text-negative tabular-nums">
              −{formatMoney(SAMPLE_ARS, 'ARS')}
            </span>
            {showUsd && (
              <span className="text-xs text-muted-foreground tabular-nums">
                {rate ? formatMoney(String(Number(SAMPLE_ARS) / rate), 'USD') : 'US$ —'}
              </span>
            )}
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {showUsd
            ? rate
              ? `Cotización de hoy (venta): ${formatMoney(String(rate), 'ARS')} por dólar.`
              : 'Todavía no hay cotización del dólar: el equivalente aparece cuando la haya.'
            : 'Con la opción apagada, los montos solo se muestran en pesos.'}
        </p>
      </section>
    </div>
  );
}
