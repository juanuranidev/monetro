import { type DateFormat, type UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { formatDateWith, formatMoney, todayInput } from '@/lib/format';
import { settingsQuery, useApiMutation } from '@/lib/queries';
import { SAMPLE_ARS } from './sample';

/** Formatos de fecha que se ofrecen. Todos muestran día, mes y año, en ese orden. */
const DATE_FORMAT_OPTIONS: { value: DateFormat; label: string }[] = [
  { value: 'dd mmm yyyy', label: '02 dic 2026' },
  { value: 'dd/mm/yyyy', label: '02/12/2026' },
  { value: 'dd-mm-yyyy', label: '02-12-2026' },
  { value: 'dd.mm.yyyy', label: '02.12.2026' },
  { value: 'dd mm yyyy', label: '02 12 2026' },
];

/** Opción "Fechas": cómo se muestra la fecha de los movimientos. Se elige, se ve la vista previa y se guarda. */
export function DatePreference() {
  const { data: settings } = useQuery(settingsQuery);
  const saved: DateFormat = settings?.dateFormat ?? 'dd mmm yyyy';
  // Elección sin guardar: la vista previa la muestra al instante; la app no cambia hasta guardar.
  const [selected, setSelected] = useState<DateFormat | null>(null);
  const chosen = selected ?? saved;
  const dirty = selected !== null && selected !== saved;
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Formato de fecha guardado',
  );
  const today = todayInput();

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Fechas</h3>
        <p className="text-sm text-muted-foreground">
          Cómo se muestra la fecha de cada movimiento. Siempre va primero el día, después el mes y
          al final el año.
        </p>
      </div>

      <section className="grid gap-3">
        <Label>Formato</Label>
        <div className="flex flex-wrap gap-2">
          {DATE_FORMAT_OPTIONS.map((option) => (
            <Button
              key={option.value}
              type="button"
              variant={chosen === option.value ? 'default' : 'outline'}
              aria-pressed={chosen === option.value}
              disabled={!settings}
              onClick={() => setSelected(option.value)}
              className="tabular-nums"
            >
              {option.label}
            </Button>
          ))}
        </div>
      </section>

      <section className="grid gap-3 border-t pt-6">
        <div className="grid gap-1">
          <h4 className="text-sm font-medium">Vista previa</h4>
          <p className="text-xs text-muted-foreground">
            Así se ve la fecha de un movimiento de hoy con el formato elegido.
          </p>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/40 px-4 py-3">
          <div className="grid min-w-0 gap-0.5">
            <span className="truncate text-sm font-medium">Supermercado</span>
            <span className="text-xs text-muted-foreground tabular-nums">
              {formatDateWith(today, chosen)}
            </span>
          </div>
          <span className="text-sm font-medium text-negative tabular-nums">
            −{formatMoney(SAMPLE_ARS, 'ARS')}
          </span>
        </div>
        <div className="flex items-center justify-end gap-2">
          {dirty && (
            <Button type="button" variant="ghost" onClick={() => setSelected(null)}>
              Descartar
            </Button>
          )}
          <Button
            type="button"
            disabled={!dirty || save.isPending}
            onClick={async () => {
              await save.mutateAsync({ dateFormat: chosen });
              setSelected(null);
            }}
          >
            {save.isPending ? 'Guardando…' : 'Guardar formato'}
          </Button>
        </div>
      </section>
    </div>
  );
}
