import type { AccountImportPreview, AccountImportStatus } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BankLogo } from '@/components/bank-logo';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { banksQuery, useApiMutation } from '@/lib/queries';

const REFRESH = [['accounts'], ['balances'], ['transactions'], ['fixed-deposits'], ['dashboard']];

/** Bancos que tienen plantilla de exportación. Hoy solo Santander. */
const IMPORTABLE_SLUGS = ['santander'];

const STATUS_OPTIONS: { value: AccountImportStatus; label: string; hint: string }[] = [
  {
    value: 'pending_review',
    label: 'Pendientes de revisar',
    hint: 'Recomendado: los movimientos quedan para revisar antes de sumar al saldo.',
  },
  { value: 'confirmed', label: 'Confirmados', hint: 'Suman al saldo y a los totales enseguida.' },
];

/**
 * Importar una cuenta desde los archivos del banco. Paso 1: banco y archivos. Paso 2: el modal final con
 * todo lo que se va a crear; nada se escribe hasta confirmar. La API vuelve a leer los archivos al confirmar.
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
  const [status, setStatus] = useState<AccountImportStatus>('pending_review');

  const bank = importable.find((b) => b.id === (bankId || importable[0]?.id));

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setStatement(null);
      setMovements(null);
      setPreview(null);
      setStatus('pending_review');
    }
  };

  const body = () => {
    const form = new FormData();
    form.append('statement', statement!);
    if (movements) form.append('movements', movements);
    form.append('status', status);
    return form;
  };

  const look = useApiMutation(
    () => api<AccountImportPreview>('/account-import/preview', { method: 'POST', body: body() }),
    [],
  );
  const apply = useApiMutation(
    () => api('/account-import/apply', { method: 'POST', body: body() }),
    REFRESH,
    'Cuenta importada',
  );

  const movementsToCreate =
    preview?.movements.filter((m) => !m.duplicate && !m.coveredByFixedDeposit) ?? [];
  const movementsSkipped =
    preview?.movements.filter((m) => m.duplicate || m.coveredByFixedDeposit) ?? [];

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
            <SelectField
              label="Banco"
              value={bank?.id ?? null}
              onChange={(v) => setBankId(v ?? '')}
              options={importable.map((b) => ({ value: b.id, label: b.name }))}
              placeholder="Elegí un banco"
            />
            {bank && (
              <div className="flex items-center gap-2 text-sm">
                <BankLogo slug={bank.slug} name={bank.name} />
                <span className="font-medium">{bank.name}</span>
                <span className="text-muted-foreground">· Más bancos llegan pronto</span>
              </div>
            )}

            <div className="grid gap-2">
              <Label htmlFor="ai-statement">Resumen de cuenta (PDF, obligatorio)</Label>
              <Input
                id="ai-statement"
                type="file"
                accept=".pdf,application/pdf"
                onChange={(e) => {
                  setStatement(e.target.files?.[0] ?? null);
                  setPreview(null);
                }}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="ai-movements">Movimientos (Excel, opcional)</Label>
              <Input
                id="ai-movements"
                type="file"
                accept=".xlsx"
                onChange={(e) => {
                  setMovements(e.target.files?.[0] ?? null);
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
                  onClick={() => look.mutate(undefined, { onSuccess: setPreview })}
                >
                  {look.isPending ? 'Leyendo…' : 'Ver qué se va a crear'}
                </Button>
              </div>
            </DialogFooter>
          </div>
        ) : (
          <div className="grid gap-5">
            <section className="grid gap-3 rounded-lg border p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-muted-foreground">Cuenta</p>
                <p className="font-medium">
                  {preview.account.existingId
                    ? `${preview.account.name} (ya existe, se reutiliza)`
                    : `${preview.account.name} (nueva)`}
                </p>
                <p className="text-muted-foreground">
                  CBU terminado en {preview.account.cbu.slice(-4)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:text-right">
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
            </section>

            <section className="grid gap-2">
              <h3 className="text-sm font-medium">
                Movimientos a crear: {preview.counts.movementsToCreate}
                {preview.counts.movementsSkipped > 0 && (
                  <span className="text-muted-foreground">
                    {' '}
                    · {preview.counts.movementsSkipped} no se crean
                  </span>
                )}
              </h3>
              {preview.movements.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No subiste movimientos: solo se crea la cuenta y sus plazos.
                </p>
              ) : (
                <div className="max-h-72 overflow-auto rounded-lg border">
                  <table className="w-full min-w-[32rem] text-sm">
                    <thead className="sticky top-0 bg-background text-left text-muted-foreground">
                      <tr>
                        <th className="p-2 font-normal">Fecha</th>
                        <th className="p-2 font-normal">Descripción</th>
                        <th className="p-2 text-right font-normal">Monto</th>
                        <th className="p-2 font-normal">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {[...movementsToCreate, ...movementsSkipped].map((m, i) => {
                        const skipped = m.duplicate || m.coveredByFixedDeposit;
                        return (
                          <tr
                            key={`${m.date}-${m.description}-${i}`}
                            className={skipped ? 'text-muted-foreground' : ''}
                          >
                            <td className="p-2 whitespace-nowrap">{formatDate(m.date)}</td>
                            <td className="p-2">{m.description}</td>
                            <td
                              className={`p-2 text-right tabular-nums ${m.type === 'income' ? 'text-positive' : 'text-negative'}`}
                            >
                              {m.type === 'income' ? '+' : '−'}
                              {formatMoney(m.amount, 'ARS')}
                            </td>
                            <td className="p-2 whitespace-nowrap">
                              {m.duplicate
                                ? 'Ya existe'
                                : m.coveredByFixedDeposit
                                  ? 'Lo crea el plazo fijo'
                                  : 'Se crea'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="grid gap-2">
              <h3 className="text-sm font-medium">
                Plazos fijos a crear: {preview.counts.fixedDepositsToCreate}
                {preview.counts.fixedDepositsSkipped > 0 && (
                  <span className="text-muted-foreground">
                    {' '}
                    · {preview.counts.fixedDepositsSkipped} ya cargados
                  </span>
                )}
              </h3>
              {preview.fixedDeposits.length === 0 ? (
                <p className="text-sm text-muted-foreground">El resumen no trae plazos fijos.</p>
              ) : (
                <ul className="grid gap-2">
                  {preview.fixedDeposits.map((fd) => (
                    <li
                      key={fd.number}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border p-3 text-sm"
                    >
                      <span>
                        {formatDate(fd.startDate)} → {formatDate(fd.maturityDate)} · TNA{' '}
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

            <section className="grid gap-2">
              <Label>Estado de los movimientos</Label>
              <div className="grid gap-2 sm:grid-cols-2">
                {STATUS_OPTIONS.map((o) => (
                  <button
                    key={o.value}
                    type="button"
                    onClick={() => setStatus(o.value)}
                    aria-pressed={status === o.value}
                    className={`rounded-lg border p-3 text-left text-sm transition-colors ${status === o.value ? 'border-primary bg-primary/5' : 'hover:bg-muted/40'}`}
                  >
                    <span className="block font-medium">{o.label}</span>
                    <span className="text-muted-foreground">{o.hint}</span>
                  </button>
                ))}
              </div>
            </section>

            {preview.account.finalBalance !== null && (
              <p className="text-sm text-muted-foreground">
                Con los movimientos confirmados, el saldo de la cuenta va a ser{' '}
                {formatMoney(preview.account.finalBalance, 'ARS')}, el del banco. Los pendientes de
                revisar no suman al saldo hasta que los confirmes.
              </p>
            )}

            <DialogFooter className="items-center sm:justify-between">
              <p className="text-sm text-destructive">{apply.error?.message}</p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  onClick={() => setPreview(null)}
                  disabled={apply.isPending}
                >
                  Volver
                </Button>
                <Button
                  disabled={apply.isPending}
                  onClick={() =>
                    apply.mutate(undefined, {
                      onSuccess: () => close(false),
                    })
                  }
                >
                  {apply.isPending ? 'Importando…' : 'Confirmar e importar'}
                </Button>
              </div>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
