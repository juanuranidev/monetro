import { type UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { settingsQuery, useApiMutation } from '@/lib/queries';

/** Opción "Plazos fijos": si el interés ganado y sin cobrar cuenta en el capital. */
export function FixedDepositsPreference() {
  const { data: settings } = useQuery(settingsQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    // Cambia el valor de cada plazo: se vuelve a pedir todo lo que lo suma.
    [['settings'], ['fixed-deposits'], ['dashboard'], ['yearly']],
    'Preferencia guardada',
  );

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Plazos fijos</h3>
        <p className="text-sm text-muted-foreground">
          Qué plata de tus plazos fijos cuenta en tu capital total.
        </p>
      </div>

      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1.5">
          <Label htmlFor="include-accrued-interest">Sumar el interés ganado y no cobrado</Label>
          <p className="text-sm text-muted-foreground">
            Tus plazos fijos van ganando interés cada día, pero esa plata la cobrás recién al final.
            Ejemplo: pusiste {formatMoney('100000', 'ARS')} y hasta hoy ganaron{' '}
            {formatMoney('3000', 'ARS')}.
          </p>
          <ul className="grid gap-1 text-sm text-muted-foreground">
            <li>
              <span className="font-medium text-foreground">Activado:</span> tu capital suma{' '}
              {formatMoney('103000', 'ARS')} (lo que pusiste más lo ganado).
            </li>
            <li>
              <span className="font-medium text-foreground">Desactivado:</span> suma{' '}
              {formatMoney('100000', 'ARS')} (solo lo que pusiste).
            </li>
          </ul>
          <p className="text-sm text-muted-foreground">
            La pantalla de Plazos fijos muestra siempre el interés, esté como esté.
          </p>
        </div>
        <Switch
          id="include-accrued-interest"
          checked={settings?.includeAccruedInterest ?? true}
          disabled={!settings || save.isPending}
          onCheckedChange={(checked) => save.mutate({ includeAccruedInterest: checked })}
        />
      </div>
    </div>
  );
}
