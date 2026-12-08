import type { AccountMovementsImportPreview, AccountMovementsImportResult } from '@monetro/shared';
import { type ReactNode, useState } from 'react';
import { FileDrop } from '@/components/file-drop';
import { Money } from '@/components/money';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api } from '@/lib/api';
import { formatDateWith } from '@/lib/format';
import { useApiMutation } from '@/lib/queries';

const REFRESH = [['transactions'], ['accounts'], ['balances'], ['dashboard']];

const shortDate = (iso: string) => formatDateWith(iso, 'dd/mm/yyyy');

const CHANGE_LABEL = { description: 'descripción', amount: 'monto', type: 'tipo' } as const;

type Preview = AccountMovementsImportPreview;
type Row = Preview['rows'][number];

/** Importa el Excel de movimientos a una cuenta de Santander: vista previa, luego confirmar. */
export function AccountMovementsImportDialog({
  open,
  onOpenChange,
  accountId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  accountId: string;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [mode, setMode] = useState<'keep' | 'replace'>('keep');
  const base = `/account-import/accounts/${accountId}/movements`;

  const look = useApiMutation((movements: File) => {
    const form = new FormData();
    form.append('movements', movements);
    return api<Preview>(`${base}/preview`, { method: 'POST', body: form });
  }, []);
  const apply = useApiMutation(
    () => {
      const form = new FormData();
      form.append('movements', file!);
      form.append('replaceModified', String(mode === 'replace'));
      return api<AccountMovementsImportResult>(`${base}/apply`, { method: 'POST', body: form });
    },
    REFRESH,
    'Movimientos importados',
  );

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setFile(null);
      setPreview(null);
      setMode('keep');
    }
  };

  const pick = (picked: File | null) => {
    setFile(picked);
    setPreview(null);
    if (!picked) return;
    look.mutate(picked, { onSuccess: setPreview });
  };

  const created = preview?.rows.filter((r) => r.status === 'create') ?? [];
  const identical = preview?.rows.filter((r) => r.status === 'identical') ?? [];
  const modified = preview?.rows.filter((r) => r.status === 'modified') ?? [];
  const toImport = (preview?.counts.create ?? 0) + (mode === 'replace' ? modified.length : 0);

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90svh] overflow-x-hidden overflow-y-auto sm:max-w-2xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="text-lg">Importar movimientos</DialogTitle>
          <DialogDescription>
            Subí el Excel de movimientos de Santander. Compara con esta cuenta y no crea nada hasta
            que confirmes.
          </DialogDescription>
        </DialogHeader>

        <FileDrop
          id="movements-import-file"
          label="Excel de movimientos"
          hint="Excel (.xlsx)"
          accept=".xlsx"
          file={file}
          onFile={pick}
        />

        {look.isPending && <p className="text-sm text-muted-foreground">Leyendo el Excel…</p>}

        {preview && (
          <div className="grid gap-5">
            <p className="text-sm text-muted-foreground tabular-nums">
              {preview.counts.create} para crear · {preview.counts.identical} ya están ·{' '}
              {preview.counts.modified} modificados
            </p>

            <Section
              title={`Se van a crear (${created.length})`}
              empty="No hay movimientos nuevos."
              count={created.length}
            >
              {created.map((row, i) => (
                <MovementLine key={i} row={row}>
                  {row.ambiguous && (
                    <p className="text-xs text-warning">
                      Hay más de un movimiento parecido en la cuenta: se crea como nuevo.
                    </p>
                  )}
                </MovementLine>
              ))}
            </Section>

            <Section
              title={`Modificados (${modified.length})`}
              empty="No hay movimientos modificados."
              hint="Existen en la cuenta, pero cambiaron descripción o monto en el Excel."
              count={modified.length}
              footer={
                modified.length > 0 && (
                  <div className="grid gap-2 pt-2">
                    <span className="text-sm font-medium">¿Qué hacemos con los modificados?</span>
                    <ToggleGroup
                      type="single"
                      variant="outline"
                      value={mode}
                      onValueChange={(v) => v && setMode(v as 'keep' | 'replace')}
                      className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row"
                    >
                      <ToggleGroupItem value="keep" className="w-full sm:w-auto">
                        Dejarlos como están
                      </ToggleGroupItem>
                      <ToggleGroupItem value="replace" className="w-full sm:w-auto">
                        Reemplazar los modificados
                      </ToggleGroupItem>
                    </ToggleGroup>
                  </div>
                )
              }
            >
              {modified.map((row, i) => (
                <MovementLine key={i} row={row}>
                  <p className="text-xs text-muted-foreground">
                    En Monetro: {row.existing?.description} ·{' '}
                    <Money amount={row.existing!.amount} currency="ARS" /> · cambia{' '}
                    {row.changes.map((c) => CHANGE_LABEL[c]).join(', ')}
                  </p>
                </MovementLine>
              ))}
            </Section>

            <Section
              title={`Ya están (${identical.length})`}
              empty="Ningún movimiento coincide."
              hint="Se ignoran: coinciden en fecha, descripción y monto."
              count={identical.length}
            >
              {identical.map((row, i) => (
                <MovementLine key={i} row={row} muted />
              ))}
            </Section>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!preview || toImport === 0 || apply.isPending}
            onClick={() =>
              apply.mutate(undefined, {
                onSuccess: () => close(false),
              })
            }
          >
            {toImport > 0 ? `Importar ${toImport} movimientos` : 'Nada para importar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Section({
  title,
  hint,
  empty,
  count,
  children,
  footer,
}: {
  title: string;
  hint?: string;
  empty: string;
  count: number;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <section className="grid min-w-0 gap-2">
      <h3 className="text-sm font-medium">{title}</h3>
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
      {count === 0 ? (
        <p className="text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="grid max-h-72 min-w-0 gap-px overflow-y-auto rounded-lg border">
          {children}
        </ul>
      )}
      {footer}
    </section>
  );
}

function MovementLine({
  row,
  muted,
  children,
}: {
  row: Row;
  muted?: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li className="grid min-w-0 gap-1 bg-card px-3 py-2">
      <div className="flex items-baseline justify-between gap-3">
        <span className={muted ? 'truncate text-muted-foreground' : 'truncate'}>
          {row.description}
        </span>
        <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
          {shortDate(row.date)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3">
        <Money
          amount={row.amount}
          currency="ARS"
          className={
            muted
              ? 'text-muted-foreground'
              : row.type === 'income'
                ? 'text-positive'
                : 'text-negative'
          }
        />
      </div>
      {children}
    </li>
  );
}
