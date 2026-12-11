import { type UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/select-field';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { formatMoney } from '@/lib/format';
import { settingsQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';

/** Largos de descripción que se ofrecen, en caracteres. Automático (null) queda como primera opción. */
const DESCRIPTION_MAX_CHARS_OPTIONS = [20, 30, 40, 60, 80, 100, 150] as const;

/** Opción "Descripciones": cómo se ve el texto largo de un movimiento en la lista. */
export function DescriptionPreference() {
  const { data: settings } = useQuery(settingsQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings']],
    'Preferencia guardada',
  );
  const full = !!settings?.fullDescriptions;
  const maxChars = settings?.descriptionMaxChars ?? null;
  const sampleText =
    'Transf recibida cvu mismo titular De juan ignacio urani cuevas / mercado pago /20431417651';
  const sample =
    !full && maxChars && sampleText.length > maxChars
      ? `${sampleText.slice(0, maxChars).trimEnd()}…`
      : sampleText;

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Descripciones</h3>
        <p className="text-sm text-muted-foreground">
          Cómo se muestra el texto largo de cada movimiento en la lista.
        </p>
      </div>

      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1.5">
          <Label htmlFor="full-descriptions">Mostrar la descripción completa</Label>
          <p className="text-sm text-muted-foreground">
            Apagada, cada descripción ocupa una línea y se corta con puntos suspensivos. Prendida,
            se ve entera aunque ocupe varias líneas.
          </p>
        </div>
        <Switch
          id="full-descriptions"
          checked={full}
          disabled={!settings || save.isPending}
          onCheckedChange={(checked) => save.mutate({ fullDescriptions: checked })}
        />
      </div>

      <div className="grid gap-3">
        <SelectField
          label="Largo máximo en caracteres"
          value={maxChars === null ? null : String(maxChars)}
          emptyLabel="Automático (una línea según el ancho)"
          disabled={!settings || save.isPending || full}
          onChange={(v) => save.mutate({ descriptionMaxChars: v === null ? null : Number(v) })}
          options={DESCRIPTION_MAX_CHARS_OPTIONS.map((n) => ({
            value: String(n),
            label: `${n} caracteres`,
          }))}
        />
        <p className="text-sm text-muted-foreground">
          {full
            ? 'No aplica mientras esté prendida la descripción completa.'
            : 'El texto se corta con “…” a esa cantidad de caracteres. El completo se ve al pasar el mouse.'}
        </p>
      </div>

      <section className="grid gap-3 border-t pt-6">
        <div className="grid gap-1">
          <h4 className="text-sm font-medium">Vista previa</h4>
          <p className="text-xs text-muted-foreground">Así se ve una descripción larga.</p>
        </div>
        <div className="flex items-center justify-between gap-4 rounded-lg bg-muted/40 px-4 py-3">
          <span
            className={cn(
              'min-w-0 text-sm font-medium',
              full ? 'break-words' : 'max-w-[260px] truncate',
            )}
          >
            {sample}
          </span>
          <span className="shrink-0 text-sm font-medium text-positive tabular-nums">
            +{formatMoney('500000', 'ARS')}
          </span>
        </div>
      </section>
    </div>
  );
}
