import { useQuery } from '@tanstack/react-query';
import type {
  AccountMovementsImportPreview,
  AccountMovementsImportResult,
  AccountMovementsImportRow,
  Currency,
} from '@monetro/shared';
import { useState } from 'react';
import { FileDrop } from '@/components/file-drop';
import { Button } from '@/components/ui/button';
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
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { MovementAmount, MovementDescription } from '@/features/transactions/movement-cells';
import { api } from '@/lib/api';
import { formatDateInList, formatMoney } from '@/lib/format';
import { accountsQuery, useApiMutation } from '@/lib/queries';
import { cn } from '@/lib/utils';

const REFRESH = [['transactions'], ['accounts'], ['balances'], ['dashboard']];

const CHANGE_LABEL = { description: 'descripción', amount: 'monto', type: 'tipo' } as const;

const TABS = [
  { status: 'create', label: 'Nuevos', empty: 'No hay movimientos nuevos' },
  { status: 'modified', label: 'Modificados', empty: 'Ningún movimiento cambió' },
  { status: 'identical', label: 'Ya están', empty: 'Ningún movimiento coincide' },
] as const;

const DEFAULT_OPTIONS = { createMissing: true, replaceModified: false, applyRules: true };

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
  const { data: accounts = [] } = useQuery(accountsQuery);
  const currency = accounts.find((a) => a.id === accountId)?.currency ?? 'ARS';
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<AccountMovementsImportPreview | null>(null);
  const [options, setOptions] = useState(DEFAULT_OPTIONS);
  const base = `/account-import/accounts/${accountId}/movements`;

  const look = useApiMutation((movements: File) => {
    const form = new FormData();
    form.append('movements', movements);
    return api<AccountMovementsImportPreview>(`${base}/preview`, { method: 'POST', body: form });
  }, []);
  const apply = useApiMutation(
    () => {
      const form = new FormData();
      form.append('movements', file!);
      for (const [key, value] of Object.entries(options)) form.append(key, String(value));
      return api<AccountMovementsImportResult>(`${base}/apply`, { method: 'POST', body: form });
    },
    REFRESH,
    'Movimientos importados',
  );

  const pick = (picked: File | null) => {
    setFile(picked);
    setPreview(null);
    look.reset();
    if (picked) look.mutate(picked, { onSuccess: setPreview });
  };

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      pick(null);
      setOptions(DEFAULT_OPTIONS);
    }
  };

  const counts = preview?.counts ?? { create: 0, modified: 0, identical: 0 };
  const toImport =
    (options.createMissing ? counts.create : 0) + (options.replaceModified ? counts.modified : 0);
  const option = (key: keyof typeof DEFAULT_OPTIONS, label: string, disabled: boolean) => (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <Label htmlFor={`mi-${key}`} className={cn(disabled && 'text-muted-foreground')}>
        {label}
      </Label>
      <Switch
        id={`mi-${key}`}
        checked={!disabled && options[key]}
        disabled={disabled}
        onCheckedChange={(on) => setOptions((o) => ({ ...o, [key]: on }))}
      />
    </div>
  );

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl [&>*]:min-w-0">
        <DialogHeader>
          <DialogTitle className="text-lg">Importar movimientos</DialogTitle>
          <DialogDescription>No se crea ni cambia nada hasta que confirmes</DialogDescription>
        </DialogHeader>

        {!preview ? (
          <>
            <FileDrop
              id="movements-import-file"
              label="Excel de movimientos de Santander"
              hint="Excel (.xlsx)"
              accept=".xlsx"
              file={file}
              onFile={pick}
            />
            {look.isPending && <p className="text-sm text-muted-foreground">Leyendo el Excel…</p>}
            {look.error && <p className="text-sm text-destructive">{look.error.message}</p>}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between gap-3 text-sm">
              <span className="truncate text-muted-foreground">{file?.name}</span>
              <Button variant="ghost" size="sm" onClick={() => pick(null)}>
                Cambiar archivo
              </Button>
            </div>

            <Tabs
              defaultValue={TABS.find((t) => counts[t.status] > 0)?.status ?? 'create'}
              className="gap-3"
            >
              <TabsList className="max-w-full justify-start">
                {TABS.map((t) => (
                  <TabsTrigger key={t.status} value={t.status} className="tabular-nums">
                    {t.label} · {counts[t.status]}
                  </TabsTrigger>
                ))}
              </TabsList>
              {TABS.map((t) => (
                <TabsContent key={t.status} value={t.status}>
                  <MovementsTable
                    rows={preview.rows.filter((r) => r.status === t.status)}
                    empty={t.empty}
                    currency={currency}
                  />
                </TabsContent>
              ))}
            </Tabs>

            <div className="divide-y rounded-lg border">
              {option('createMissing', 'Crear los nuevos', counts.create === 0)}
              {option('replaceModified', 'Modificar los existentes', counts.modified === 0)}
              {option(
                'applyRules',
                'Aplicar mis reglas a los nuevos',
                counts.create === 0 || !options.createMissing,
              )}
            </div>
          </>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => close(false)}>
            Cancelar
          </Button>
          <Button
            disabled={!preview || toImport === 0 || apply.isPending}
            onClick={() => apply.mutate(undefined, { onSuccess: () => close(false) })}
          >
            {toImport === 0
              ? 'Importar'
              : `Importar ${toImport} ${toImport === 1 ? 'movimiento' : 'movimientos'}`}
          </Button>
        </DialogFooter>
        {apply.error && <p className="text-sm text-destructive">{apply.error.message}</p>}
      </DialogContent>
    </Dialog>
  );
}

/** Alto fijo: el modal no cambia de tamaño al pasar de pestaña. */
function MovementsTable({
  rows,
  empty,
  currency,
}: {
  rows: AccountMovementsImportRow[];
  empty: string;
  currency: Currency;
}) {
  return (
    <div className="h-64 overflow-y-auto rounded-lg border">
      {rows.length === 0 ? (
        <p className="grid h-full place-items-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        // Sin <Table>: su contenedor con scroll propio impide que el encabezado quede fijo.
        <table className="w-full table-fixed text-sm">
          <TableHeader className="sticky top-0 z-10 bg-popover">
            <TableRow className="hover:bg-transparent">
              <TableHead className="w-18 pl-3">Fecha</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead className="w-32 pr-3 text-right">Monto</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => (
              <TableRow key={i}>
                <TableCell className="pl-3 text-muted-foreground tabular-nums">
                  {formatDateInList(row.date)}
                </TableCell>
                <TableCell className="whitespace-normal">
                  <span className="flex min-w-0">
                    <MovementDescription text={row.description} />
                  </span>
                  {row.status === 'modified' && row.existing && (
                    <span className="block text-xs break-words text-muted-foreground">
                      Cambia {row.changes.map((c) => CHANGE_LABEL[c]).join(', ')}. Hoy:{' '}
                      {row.changes.includes('description') && `${row.existing.description} · `}
                      {formatMoney(row.existing.amount, currency)}
                    </span>
                  )}
                  {row.ambiguous && (
                    <span className="block text-xs text-warning">
                      Hay más de uno parecido en la cuenta
                    </span>
                  )}
                </TableCell>
                <TableCell
                  className={cn(
                    'pr-3 text-right font-semibold tabular-nums',
                    row.type === 'income' && 'text-positive',
                  )}
                >
                  <MovementAmount type={row.type} amount={row.amount} currency={currency} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </table>
      )}
    </div>
  );
}
