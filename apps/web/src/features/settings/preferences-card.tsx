import type { UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { settingsQuery, useApiMutation } from '@/lib/queries';

export function PreferencesCard() {
  const { data: settings } = useQuery(settingsQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );

  return (
    <Card>
      <CardHeader>
        <CardTitle>Preferencias</CardTitle>
        <CardDescription>Cómo se muestran los montos.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center justify-between gap-6">
          <div className="grid gap-1">
            <Label htmlFor="show-usd-equivalent">Mostrar el equivalente en dólares</Label>
            <p className="text-xs text-muted-foreground">
              Debajo de cada monto en pesos de los movimientos, en letra chica, con la cotización
              del dólar del día.
            </p>
          </div>
          <Switch
            id="show-usd-equivalent"
            checked={!!settings?.showUsdEquivalent}
            disabled={!settings || save.isPending}
            onCheckedChange={(checked) => save.mutate({ showUsdEquivalent: checked })}
          />
        </div>
      </CardContent>
    </Card>
  );
}
