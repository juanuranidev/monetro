import { type UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Info } from '@/components/icons';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import { settingsQuery, useApiMutation } from '@/lib/queries';

/** Opción "Transferencias": si la categoría de un movimiento se aplica también al otro movimiento de la transferencia. */
export function TransferPreference() {
  const { data: settings } = useQuery(settingsQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Transferencias</h3>
        <p className="text-sm text-muted-foreground">
          Cómo se categorizan las transferencias entre tus cuentas.
        </p>
      </div>

      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1.5">
          <div className="flex items-center gap-1.5">
            <Label htmlFor="propagate-transfer-category">
              Aplicar la categoría al otro movimiento
            </Label>
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  aria-label="Qué hace esta opción"
                  className="cursor-help text-muted-foreground/70"
                >
                  <Info className="size-3.5" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="max-w-64">
                Si una transferencia entre tus cuentas ya está vinculada, al categorizar uno de sus
                dos movimientos, el otro recibe la misma categoría, aunque tuviera otra. Con la
                opción apagada, cada movimiento se categoriza por separado.
              </TooltipContent>
            </Tooltip>
          </div>
          <p className="text-sm text-muted-foreground">
            Al asignarle una categoría a un movimiento de una transferencia entre tus cuentas, la
            misma categoría queda también en el otro. Si el otro tenía una distinta, se reemplaza.
          </p>
        </div>
        <Switch
          id="propagate-transfer-category"
          checked={!!settings?.propagateTransferCategory}
          disabled={!settings || save.isPending}
          onCheckedChange={(checked) => save.mutate({ propagateTransferCategory: checked })}
        />
      </div>
    </div>
  );
}
