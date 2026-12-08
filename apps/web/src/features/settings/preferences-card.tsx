import type { DateFormat, UpdateUserSettingsInput } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import {
  AlignLeft,
  ArrowsLeftRight,
  CalendarClock,
  Coins,
  GraduationCap,
  Info,
  PiggyBank,
} from '@/components/icons';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/select-field';
import { Switch } from '@/components/ui/switch';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { api } from '@/lib/api';
import { formatDateWith, formatMoney, todayInput } from '@/lib/format';
import { dollarRateQuery, settingsQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';
import { TutorialsPreference } from '@/features/tutorial/tutorials-card';

/** Monto de ejemplo para la vista previa: un movimiento de supermercado. */
const SAMPLE_ARS = '1500';

/** Formatos de fecha que se ofrecen. Todos muestran día, mes y año, en ese orden. */
const DATE_FORMAT_OPTIONS: { value: DateFormat; label: string }[] = [
  { value: 'dd mmm yyyy', label: '02 dic 2026' },
  { value: 'dd/mm/yyyy', label: '02/12/2026' },
  { value: 'dd-mm-yyyy', label: '02-12-2026' },
  { value: 'dd.mm.yyyy', label: '02.12.2026' },
  { value: 'dd mm yyyy', label: '02 12 2026' },
];

/** Largos de descripción que se ofrecen, en caracteres. Automático (null) queda como primera opción. */
const DESCRIPTION_MAX_CHARS_OPTIONS = [20, 30, 40, 60, 80, 100, 150] as const;

/** Opciones de preferencias: el menú de la izquierda. Para agregar una, sumá una entrada acá. */
const SECTIONS = [
  { key: 'montos', label: 'Montos', icon: Coins },
  { key: 'plazos', label: 'Plazos fijos', icon: PiggyBank },
  { key: 'fechas', label: 'Fechas', icon: CalendarClock },
  { key: 'descripciones', label: 'Descripciones', icon: AlignLeft },
  { key: 'transferencias', label: 'Transferencias', icon: ArrowsLeftRight },
  { key: 'tutoriales', label: 'Tutoriales', icon: GraduationCap },
] as const;

/**
 * Preferencias en dos paneles, como el menú de configuración de macOS: a la izquierda las opciones,
 * a la derecha la opción elegida con su control y una vista previa.
 */
export function PreferencesTab() {
  const [selected, setSelected] = useState<(typeof SECTIONS)[number]['key']>('montos');
  return (
    <Card>
      <CardContent className="grid gap-6 md:grid-cols-[200px_minmax(0,1fr)]">
        <nav aria-label="Opciones de preferencias" className="grid content-start gap-1">
          {SECTIONS.map((s) => (
            <button
              key={s.key}
              type="button"
              aria-current={selected === s.key ? 'true' : undefined}
              onClick={() => setSelected(s.key)}
              className={cn(
                'flex items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm transition-colors',
                selected === s.key
                  ? 'bg-muted font-medium text-foreground'
                  : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
              )}
            >
              <s.icon className="size-4" />
              {s.label}
            </button>
          ))}
        </nav>
        <div className="min-w-0">
          {selected === 'montos' && <MontosPreference />}
          {selected === 'plazos' && <FixedDepositsPreference />}
          {selected === 'fechas' && <DatePreference />}
          {selected === 'descripciones' && <DescriptionPreference />}
          {selected === 'transferencias' && <TransferPreference />}
          {selected === 'tutoriales' && <TutorialsPreference />}
        </div>
      </CardContent>
    </Card>
  );
}

/** Opción "Montos": el equivalente en dólares debajo de cada monto en pesos, con vista previa. */
function MontosPreference() {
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
        <p className="text-sm text-muted-foreground">Cómo se muestran los montos en pesos.</p>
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

/** Opción "Plazos fijos": si el interés ganado y sin cobrar cuenta en el capital. */
function FixedDepositsPreference() {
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

/** Opción "Fechas": cómo se muestra la fecha de los movimientos. Se elige, se ve la vista previa y se guarda. */
function DatePreference() {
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

/** Opción "Descripciones": cómo se ve el texto largo de un movimiento en la lista. */
function DescriptionPreference() {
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

/** Opción "Transferencias": si la categoría de un movimiento se aplica también al otro movimiento de la transferencia. */
function TransferPreference() {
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
