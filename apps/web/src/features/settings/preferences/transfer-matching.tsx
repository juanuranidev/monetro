import { type TransferMatchMode, type UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { TransferSuggestionsDialog } from '@/features/transactions/transfer-suggestions';
import { TransferMatchingPreview } from './transfer-matching-preview';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/select-field';
import { Switch } from '@/components/ui/switch';
import { api } from '@/lib/api';
import { settingsQuery, transferSuggestionsQuery, useApiMutation } from '@/lib/queries';

/** Qué hace Monetro con los pares que parecen una transferencia entre tus cuentas. */
const MATCH_MODE_OPTIONS: { value: TransferMatchMode; label: string; hint: string }[] = [
  { value: 'suggest', label: 'Sugerir', hint: 'Te muestra los pares y vos confirmás cada uno.' },
  {
    value: 'auto',
    label: 'Vincular solo',
    hint: 'Vincula cuando hay un único par posible. Los probables se sugieren.',
  },
  { value: 'off', label: 'Apagado', hint: 'No busca pares.' },
];

const MATCH_DAYS_OPTIONS = [
  { value: '0', label: 'El mismo día' },
  { value: '1', label: 'Hasta 1 día de diferencia' },
  { value: '2', label: 'Hasta 2 días de diferencia' },
  { value: '3', label: 'Hasta 3 días de diferencia' },
];

/**
 * Emparejado de transferencias: qué hace Monetro cuando un movimiento nuevo tiene su otra pata en otra
 * cuenta. Monto, moneda y tipo opuesto (gasto contra ingreso) siempre tienen que coincidir.
 */
export function TransferMatchPreference() {
  const { data: settings } = useQuery(settingsQuery);
  const save = useApiMutation(
    (body: UpdateUserSettingsInput) => api('/users/me/settings', { method: 'PATCH', body }),
    [['settings'], ['transfer-suggestions']],
    'Preferencia guardada',
  );
  const [draft, setDraft] = useState<string | null>(null);
  const saved = (settings?.transferMatchKeywords ?? []).join(', ');
  const keywords = (draft ?? saved)
    .split(',')
    .map((k) => k.trim())
    .filter(Boolean);
  const mode = settings?.transferMatchMode ?? 'suggest';
  const off = mode === 'off';

  return (
    <div className="grid gap-8">
      <div className="grid gap-1.5">
        <h3 className="text-base font-semibold">Detectar transferencias</h3>
        <p className="text-sm text-muted-foreground">
          Cuando entra un movimiento (por mail, Excel, resumen, Mercado Pago o a mano) se busca en
          tus otras cuentas el que sea su otra pata. Siempre tienen que coincidir el monto y la
          moneda, y uno tiene que ser un gasto y el otro un ingreso.
        </p>
      </div>

      <div className="grid gap-2">
        <Label>Qué hacer</Label>
        <div className="flex flex-wrap gap-2">
          {MATCH_MODE_OPTIONS.map((o) => (
            <Button
              key={o.value}
              type="button"
              variant={mode === o.value ? 'default' : 'outline'}
              aria-pressed={mode === o.value}
              disabled={!settings || save.isPending}
              onClick={() => save.mutate({ transferMatchMode: o.value })}
            >
              {o.label}
            </Button>
          ))}
        </div>
        <p className="text-sm text-muted-foreground">
          {MATCH_MODE_OPTIONS.find((o) => o.value === mode)?.hint} Al vincular, los dos movimientos
          quedan fuera de las estadísticas.
        </p>
      </div>

      <SelectField
        label="Diferencia de fecha"
        value={String(settings?.transferMatchDays ?? 0)}
        disabled={!settings || save.isPending || off}
        onChange={(v) => save.mutate({ transferMatchDays: Number(v ?? 0) })}
        options={MATCH_DAYS_OPTIONS}
      />

      <div className="flex items-start justify-between gap-6">
        <div className="grid gap-1.5">
          <Label htmlFor="match-description">
            Exigir palabras de transferencia en la descripción
          </Label>
          <p className="text-sm text-muted-foreground">
            Las dos descripciones tienen que contener alguna de las palabras de abajo. Apagado,
            alcanza con que coincidan monto y fecha: es más propenso a falsos pares.
          </p>
        </div>
        <Switch
          id="match-description"
          checked={settings?.transferMatchDescription ?? true}
          disabled={!settings || save.isPending || off}
          onCheckedChange={(checked) => save.mutate({ transferMatchDescription: checked })}
        />
      </div>

      <div className="grid gap-2">
        <Label htmlFor="match-keywords">Palabras (separadas por coma)</Label>
        <div className="flex gap-2">
          <Input
            id="match-keywords"
            value={draft ?? saved}
            disabled={!settings || off || !(settings?.transferMatchDescription ?? true)}
            onChange={(e) => setDraft(e.target.value)}
          />
          <Button
            type="button"
            disabled={draft === null || keywords.length === 0 || save.isPending}
            onClick={async () => {
              await save.mutateAsync({ transferMatchKeywords: keywords });
              setDraft(null);
            }}
          >
            Guardar
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Sin importar mayúsculas ni tildes. Ejemplo: debin, transferencia, envio de dinero.
        </p>
      </div>

      <ReviewNow disabled={mode === 'off'} />

      {settings && <TransferMatchingPreview settings={settings} />}
    </div>
  );
}

/** Cuántos pares de todo el historial se detectan con esta configuración, y acceso para revisarlos. */
function ReviewNow({ disabled }: { disabled: boolean }) {
  const { data = [], isPending } = useQuery(transferSuggestionsQuery);
  const [open, setOpen] = useState(false);
  const probables = data.filter((s) => s.ambiguous).length;
  return (
    <section className="flex items-center justify-between gap-4 rounded-lg border px-4 py-3">
      <div className="grid gap-0.5">
        <p className="text-sm font-medium">Revisar movimientos ahora</p>
        <p className="text-sm text-muted-foreground">
          {disabled
            ? 'El emparejado está apagado.'
            : isPending
              ? 'Buscando…'
              : data.length === 0
                ? 'No hay pares sin vincular con esta configuración.'
                : `${data.length === 1 ? '1 par' : `${data.length} pares`} sin vincular en todo tu historial${probables > 0 ? `, ${probables} probables` : ''}.`}
        </p>
      </div>
      <Button
        type="button"
        variant="outline"
        disabled={disabled || data.length === 0}
        onClick={() => setOpen(true)}
      >
        Revisar
      </Button>
      <TransferSuggestionsDialog open={open} onOpenChange={setOpen} suggestions={data} />
    </section>
  );
}
