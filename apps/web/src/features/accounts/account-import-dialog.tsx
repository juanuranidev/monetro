import { type AccountImportPreview, type AccountImportStatus, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BankLogo } from '@/components/bank-logo';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Upload } from '@/components/icons';
import { type ImportGuideStep, IMPORT_GUIDES } from './account-import-guides';
import { api } from '@/lib/api';
import { formatDateWith, formatMoney } from '@/lib/format';
import { banksQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';

const REFRESH = [
  ['accounts'],
  ['balances'],
  ['transactions'],
  ['fixed-deposits'],
  ['credit-cards'],
  ['dashboard'],
];

/** Fecha de revisión en dd/mm/yyyy, sin importar el formato elegido en Configuración. */
const shortDate = (iso: string) => formatDateWith(iso, 'dd/mm/yyyy');

/** Zona para soltar un archivo o hacer clic y elegirlo. */
function FileDrop({
  id,
  label,
  hint,
  accept,
  file,
  onFile,
}: {
  id: string;
  label: string;
  hint: string;
  accept: string;
  file: File | null;
  onFile: (file: File | null) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <div className="grid content-start gap-2">
      <Label htmlFor={id}>{label}</Label>
      <label
        htmlFor={id}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          const dropped = e.dataTransfer.files[0];
          if (dropped) onFile(dropped);
        }}
        className={cn(
          'grid min-h-36 cursor-pointer place-items-center gap-2 rounded-xl border border-dashed px-4 py-6 text-center transition-colors hover:bg-muted/40',
          over && 'border-primary bg-primary/5',
          file && 'border-solid',
        )}
      >
        <span className="mx-auto grid size-10 place-items-center rounded-lg border bg-background">
          <Upload className="size-5 text-muted-foreground" />
        </span>
        {file ? (
          <span className="grid min-w-0 gap-0.5">
            <span className="truncate text-sm font-medium">{file.name}</span>
            <span className="text-xs text-muted-foreground">Hacé clic para cambiarlo</span>
          </span>
        ) : (
          <span className="grid gap-0.5">
            <span className="text-sm font-medium">Arrastrá el archivo acá</span>
            <span className="text-xs text-muted-foreground">o hacé clic · {hint}</span>
          </span>
        )}
        <input
          id={id}
          type="file"
          accept={accept}
          className="sr-only"
          onChange={(e) => onFile(e.target.files?.[0] ?? null)}
        />
      </label>
    </div>
  );
}

/** Captura de dónde sacar un dato. Sin imagen, muestra un espacio reservado del mismo tamaño. */
function GuideCard({ step }: { step: ImportGuideStep }) {
  return (
    <figure className="grid content-start gap-2 rounded-lg border p-3">
      {step.image ? (
        <img
          src={step.image}
          alt={step.alt}
          className="aspect-video w-full rounded-md border object-cover"
        />
      ) : (
        <div
          role="img"
          aria-label={`Captura pendiente: ${step.alt}`}
          className="grid aspect-video place-items-center rounded-md border border-dashed bg-muted/40 px-3 text-center text-xs text-muted-foreground"
        >
          Espacio para la captura
        </div>
      )}
      <figcaption className="grid gap-0.5 text-sm">
        <span className="font-medium">{step.label}</span>
        <span className="text-muted-foreground">{step.caption}</span>
      </figcaption>
    </figure>
  );
}

/** Bancos que tienen plantilla de exportación. Hoy solo Santander. */
const IMPORTABLE_SLUGS = ['santander'];

/** "new": crear una cuenta nueva. Cualquier otro valor es el id de una cuenta del mismo banco. */
const NEW_ACCOUNT = 'new';

const STATUS_OPTIONS: { value: AccountImportStatus; label: string; hint: string }[] = [
  { value: 'pending_review', label: 'Pendientes', hint: 'Para revisar antes de sumar al saldo.' },
  { value: 'confirmed', label: 'Confirmados', hint: 'Suman al saldo y a los totales enseguida.' },
];

interface Choice {
  target: string;
  selected: number[] | undefined;
}

/**
 * Importar una cuenta desde los archivos del banco. Paso 1: banco y archivos. Paso 2: el modal final con
 * todo lo que se va a crear; nada se escribe hasta confirmar. La API vuelve a leer los archivos en cada paso.
 */
export function AccountImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: banks = [] } = useQuery(banksQuery);
  const importable = banks.filter((b) => b.slug && IMPORTABLE_SLUGS.includes(b.slug));
  const [bankId, setBankId] = useState<string>('');
  const [statement, setStatement] = useState<File | null>(null);
  const [movements, setMovements] = useState<File | null>(null);
  const [preview, setPreview] = useState<AccountImportPreview | null>(null);
  const [target, setTarget] = useState<string>(NEW_ACCOUNT);
  const [selected, setSelected] = useState<number[]>([]);
  const [status, setStatus] = useState<AccountImportStatus>('pending_review');

  const bank = importable.find((b) => b.id === (bankId || importable[0]?.id));

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setStatement(null);
      setMovements(null);
      setPreview(null);
      setTarget(NEW_ACCOUNT);
      setSelected([]);
      setStatus('pending_review');
    }
  };

  const body = (choice: Choice) => {
    const form = new FormData();
    form.append('statement', statement!);
    if (movements) form.append('movements', movements);
    if (choice.target !== NEW_ACCOUNT) form.append('targetAccountId', choice.target);
    if (choice.selected) form.append('selected', JSON.stringify(choice.selected));
    return form;
  };

  /** Cada cambio (cuenta, movimientos elegidos) vuelve a calcular la vista previa en la API. */
  const look = useApiMutation(
    (choice: Choice) =>
      api<AccountImportPreview>('/account-import/preview', { method: 'POST', body: body(choice) }),
    [],
  );
  const apply = useApiMutation(
    (choice: Choice) => {
      const form = body(choice);
      form.append('status', status);
      return api('/account-import/apply', { method: 'POST', body: form });
    },
    REFRESH,
    'Cuenta importada',
  );

  const load = (choice: Choice) =>
    look.mutate(choice, {
      onSuccess: (data) => {
        setPreview(data);
        setTarget(choice.target);
        setSelected(data.movements.filter((m) => m.selected).map((m) => m.index));
      },
    });

  const selectable = preview?.movements.filter((m) => m.selectable) ?? [];
  const allSelected = selectable.length > 0 && selectable.every((m) => selected.includes(m.index));
  const choice = (next: Partial<Choice>): Choice => ({
    target,
    selected,
    ...next,
  });
  const cbuLast4 = (cbu: string | null) => (cbu ? cbu.slice(-4) : '—');

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90svh] overflow-x-hidden overflow-y-auto sm:max-w-3xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="text-lg">Importar cuenta</DialogTitle>
          <DialogDescription>
            {preview
              ? 'Esto es lo que se va a crear. Nada se guarda hasta confirmar.'
              : 'Subí el resumen del banco. Monetro crea la cuenta con su saldo y lo que traigan los archivos.'}
          </DialogDescription>
        </DialogHeader>

        {!preview ? (
          <div className="grid gap-5">
            <Tabs value={bank?.id ?? ''} onValueChange={setBankId} className="gap-4">
              <TabsList aria-label="Banco" className="w-full justify-start overflow-x-auto">
                {banks.map((b) => {
                  const ok = importable.some((i) => i.id === b.id);
                  return (
                    <TabsTrigger key={b.id} value={b.id} disabled={!ok} className="gap-2">
                      <BankLogo slug={b.slug} name={b.name} />
                      {b.name}
                      {!ok && <span className="text-xs text-muted-foreground">(sin plantilla)</span>}
                    </TabsTrigger>
                  );
                })}
              </TabsList>
              {banks.map((b) => {
                const guides = b.slug ? IMPORT_GUIDES[b.slug] : undefined;
                return (
                  <TabsContent key={b.id} value={b.id} className="grid gap-3">
                    {guides ? (
                      <>
                        <p className="text-sm text-muted-foreground">
                          Cómo sacar cada archivo de {b.name.replace(/^Banco\s+/i, '')}:
                        </p>
                        <div className="grid gap-3 md:grid-cols-2">
                          {guides.map((step) => (
                            <GuideCard key={step.key} step={step} />
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
                        Todavía no se puede importar una cuenta desde {b.name}.
                      </p>
                    )}
                  </TabsContent>
                );
              })}
            </Tabs>

            <div className="grid gap-4 md:grid-cols-2">
              <FileDrop
                id="ai-statement"
                label="Resumen de cuenta"
                hint="PDF · obligatorio"
                accept=".pdf,application/pdf"
                file={statement}
                onFile={(f) => {
                  setStatement(f);
                  setPreview(null);
                }}
              />
              <FileDrop
                id="ai-movements"
                label="Movimientos"
                hint="Excel (.xlsx) · opcional"
                accept=".xlsx"
                file={movements}
                onFile={(f) => {
                  setMovements(f);
                  setPreview(null);
                }}
              />
            </div>

            <DialogFooter className="items-center sm:justify-between">
              <p className="text-sm text-destructive">{look.error?.message}</p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => close(false)}>
                  Cancelar
                </Button>
                <Button
                  disabled={!statement || !bank || look.isPending}
                  onClick={() => load({ target: NEW_ACCOUNT, selected: undefined })}
                >
                  {look.isPending ? 'Leyendo…' : 'Revisar datos'}
                </Button>
              </div>
            </DialogFooter>
          </div>
        ) : (
          <div className="grid gap-4">
            <section className="grid gap-3 rounded-lg border p-3 text-sm">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-muted-foreground">Cuenta</p>
                  <p className="font-medium">
                    {preview.account.matchedByCbu
                      ? `${preview.account.name} (mismo CBU, se reutiliza)`
                      : preview.account.existingId
                        ? `Se carga en ${preview.account.candidates.find((c) => c.id === preview.account.existingId)?.name ?? 'la cuenta elegida'}`
                        : `${preview.account.name} (cuenta nueva)`}
                  </p>
                  <p className="text-muted-foreground">
                    CBU del resumen terminado en {cbuLast4(preview.account.cbu)}
                  </p>
                </div>
                <div className="flex gap-4 text-right">
                  <div>
                    <p className="text-muted-foreground">Saldo del banco</p>
                    <p className="font-medium tabular-nums">
                      {formatMoney(preview.account.bankBalance, 'ARS')}
                    </p>
                  </div>
                  {preview.account.initialBalance !== null && (
                    <div>
                      <p className="text-muted-foreground">Saldo inicial</p>
                      <p className="font-medium tabular-nums">
                        {formatMoney(preview.account.initialBalance, 'ARS')}
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {!preview.account.matchedByCbu && preview.account.candidates.length > 0 && (
                <div className="grid gap-1 border-t pt-3">
                  <SelectField
                    label="El CBU no coincide con ninguna cuenta: elegí dónde cargarla"
                    value={target}
                    onChange={(v) => {
                      if (v) load(choice({ target: v }));
                    }}
                    options={[
                      {
                        value: NEW_ACCOUNT,
                        label: `Crear cuenta nueva (${bank?.name ?? 'Santander'})`,
                      },
                      ...preview.account.candidates.map((c) => ({
                        value: c.id,
                        label: `${c.name} · CBU …${cbuLast4(c.cbu)}`,
                      })),
                    ]}
                  />
                </div>
              )}
            </section>

            <Tabs defaultValue="movements" className="grid gap-3">
              <TabsList className="h-auto flex-wrap justify-start">
                <TabsTrigger value="movements">
                  Movimientos · {preview.counts.movementsToCreate}
                </TabsTrigger>
                <TabsTrigger value="fixed">
                  Plazos fijos · {preview.counts.fixedDepositsToCreate}
                </TabsTrigger>
                {preview.cards.map((card) => (
                  <TabsTrigger key={card.lastFour} value={`card-${card.lastFour}`}>
                    Tarjeta …{card.lastFour}
                  </TabsTrigger>
                ))}
              </TabsList>

              <TabsContent value="movements">
                <section className="grid gap-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-medium">
                      Movimientos: {preview.counts.movementsToCreate} a crear
                      {preview.counts.movementsSkipped > 0 && (
                        <span className="text-muted-foreground">
                          {' '}
                          · {preview.counts.movementsSkipped} sin importar
                        </span>
                      )}
                    </h3>
                    {selectable.length > 0 && (
                      <label className="flex items-center gap-2 text-sm">
                        <Switch
                          size="sm"
                          checked={allSelected}
                          disabled={look.isPending}
                          onCheckedChange={(on) =>
                            load(choice({ selected: on ? selectable.map((m) => m.index) : [] }))
                          }
                        />
                        Incluir todos
                      </label>
                    )}
                  </div>
                  {preview.movements.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No subiste movimientos: solo se crea la cuenta y sus plazos.
                    </p>
                  ) : (
                    <div className="max-h-80 overflow-auto rounded-lg border">
                      <table className="w-full min-w-[30rem] text-xs sm:text-sm">
                        <thead className="sticky top-0 z-10 bg-popover text-left text-muted-foreground">
                          <tr>
                            <th className="w-8 p-2" />
                            <th className="p-2 font-normal">Fecha</th>
                            <th className="p-2 font-normal">Descripción</th>
                            <th className="p-2 text-right font-normal">Monto</th>
                            <th className="p-2 font-normal">Estado</th>
                          </tr>
                        </thead>
                        <tbody>
                          {preview.movements.map((m) => {
                            const isOn = selected.includes(m.index);
                            const label = m.coveredByFixedDeposit
                              ? 'Lo crea el plazo fijo'
                              : m.duplicate
                                ? 'Ya existe'
                                : isOn
                                  ? 'Se importa'
                                  : 'No se importa';
                            return (
                              <tr
                                key={m.index}
                                className={`border-t ${isOn ? '' : 'text-muted-foreground'}`}
                              >
                                <td className="p-2">
                                  <Checkbox
                                    aria-label={`Importar ${m.description}`}
                                    checked={isOn}
                                    disabled={!m.selectable || look.isPending}
                                    onCheckedChange={(on) => {
                                      const next = on
                                        ? [...selected, m.index]
                                        : selected.filter((i) => i !== m.index);
                                      load(choice({ selected: next }));
                                    }}
                                  />
                                </td>
                                <td className="p-2 whitespace-nowrap">{shortDate(m.date)}</td>
                                <td className="p-2">{m.description}</td>
                                <td
                                  className={`p-2 text-right whitespace-nowrap tabular-nums ${m.type === 'income' ? 'text-positive' : 'text-negative'}`}
                                >
                                  {m.type === 'income' ? '+' : '−'}
                                  {formatMoney(m.amount, 'ARS')}
                                </td>
                                <td className="p-2 whitespace-nowrap">{label}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </TabsContent>

              <TabsContent value="fixed">
                <section className="grid gap-2">
                  <h3 className="text-sm font-medium">
                    Plazos fijos: {preview.counts.fixedDepositsToCreate} a crear
                    {preview.counts.fixedDepositsSkipped > 0 && (
                      <span className="text-muted-foreground">
                        {' '}
                        · {preview.counts.fixedDepositsSkipped} ya cargados
                      </span>
                    )}
                  </h3>
                  {preview.fixedDeposits.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      El resumen no trae plazos fijos.
                    </p>
                  ) : (
                    <ul className="grid gap-1.5">
                      {preview.fixedDeposits.map((fd) => (
                        <li
                          key={fd.number}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs sm:text-sm"
                        >
                          <span>
                            {shortDate(fd.startDate)} → {shortDate(fd.maturityDate)} · TNA{' '}
                            {Number(fd.tna)}%
                          </span>
                          <span className="tabular-nums">{formatMoney(fd.principal, 'ARS')}</span>
                          <span className="text-muted-foreground">
                            {fd.duplicate ? 'Ya cargado' : 'Se crea'}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </TabsContent>

              {preview.cards.map((card) => (
                <TabsContent key={card.lastFour} value={`card-${card.lastFour}`}>
                  <section className="grid gap-2">
                    <h3 className="text-sm font-medium">
                      Tarjeta {LABELS.cardBrand[card.brand]} {LABELS.cardLevel[card.level]} …
                      {card.lastFour}
                      <span className="text-muted-foreground">
                        {card.existingId
                          ? ' · Ya existe: no se toca ni se cargan sus consumos'
                          : ` · Se crea con ${card.consumptions.length} consumos`}
                      </span>
                    </h3>
                    {card.consumptions.length > 0 && (
                      <ul className="grid max-h-60 gap-1 overflow-auto text-xs sm:text-sm">
                        {card.consumptions.map((c, i) => (
                          <li
                            key={i}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-1.5"
                          >
                            <span>
                              {shortDate(c.date)} · {c.description}
                            </span>
                            <span className="text-negative tabular-nums">
                              −{formatMoney(c.amount, c.currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </section>
                </TabsContent>
              ))}
            </Tabs>

            <section className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-muted-foreground">Estado de los movimientos:</span>
              {STATUS_OPTIONS.map((o) => (
                <Button
                  key={o.value}
                  type="button"
                  size="sm"
                  variant={status === o.value ? 'default' : 'outline'}
                  aria-pressed={status === o.value}
                  onClick={() => setStatus(o.value)}
                >
                  {o.label}
                </Button>
              ))}
              <span className="text-xs text-muted-foreground">
                {STATUS_OPTIONS.find((o) => o.value === status)?.hint}
              </span>
            </section>

            {preview.account.finalBalance !== null && (
              <p className="text-xs text-muted-foreground">
                Con los movimientos confirmados, el saldo va a ser{' '}
                {formatMoney(preview.account.finalBalance, 'ARS')}: el saldo del resumen al corte
                más los movimientos posteriores. Los pendientes no suman hasta que los confirmes.
              </p>
            )}

            <DialogFooter className="items-center sm:justify-between">
              <p className="text-sm text-destructive">
                {apply.error?.message ?? look.error?.message}
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setPreview(null)}
                  disabled={apply.isPending}
                >
                  Volver
                </Button>
                <Button
                  disabled={apply.isPending || look.isPending}
                  onClick={() => apply.mutate(choice({}), { onSuccess: () => close(false) })}
                >
                  {apply.isPending ? 'Importando…' : 'Importar'}
                </Button>
              </div>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
