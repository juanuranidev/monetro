import type { FixedDepositImportPreview } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { BankLogo } from '@/components/bank-logo';
import { ImportRangeField } from '@/components/import-range-field';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { currentMonth, formatDate, formatMoney } from '@/lib/format';
import { accountsQuery, banksQuery, useApiMutation } from '@/lib/queries';

const REFRESH = [['fixed-deposits'], ['balances'], ['transactions'], ['dashboard']];

/**
 * Importación explícita: el usuario elige la cuenta de origen y sube el archivo de tenencia del banco;
 * al tener las dos cosas se lee solo y muestra qué se va a crear, y confirma. El banco sale de la
 * cuenta. La API vuelve a leer el archivo en cada paso; si una fila no se lee, no crea nada.
 */
export function FixedDepositImport({ onDone }: { onDone: () => void }) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: banks = [] } = useQuery(banksQuery);
  const [accountId, setAccountId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<FixedDepositImportPreview | null>(null);

  const account = accounts.find((a) => a.id === accountId);
  const bank = banks.find((b) => b.id === account?.bankId);
  // Sin banco, o con un banco sin plantilla de plazos fijos: no hay nada que importar, se carga a mano.
  const blockedFor = (id: string) => {
    const a = accounts.find((x) => x.id === id);
    if (!a) return null;
    if (!a.bankId) return 'Esta cuenta no tiene banco: cargalo a mano.';
    const b = banks.find((x) => x.id === a.bankId);
    return b?.fixedDepositImport
      ? null
      : 'Este banco todavía no tiene plantilla de plazos fijos, cargalo a mano.';
  };
  const blocked = blockedFor(accountId);

  const body = (id: string, f: File) => {
    const form = new FormData();
    form.append('accountId', id);
    form.append('file', f);
    // v1: solo el mes actual. Otros períodos se habilitan cuando se agreguen al componente.
    form.append('range', JSON.stringify({ mode: 'month', month: currentMonth() }));
    return form;
  };

  const look = useApiMutation(
    (v: { accountId: string; file: File }) =>
      api<FixedDepositImportPreview>('/fixed-deposits/import/preview', {
        method: 'POST',
        body: body(v.accountId, v.file),
      }),
    [],
  );
  const confirm = useApiMutation(
    () =>
      api<{ created: number; skipped: number }>('/fixed-deposits/import', {
        method: 'POST',
        body: body(accountId, file!),
      }),
    REFRESH,
    'Plazos fijos importados',
  );

  // Con la cuenta y el archivo elegidos, el archivo se lee al instante y se muestra qué se va a crear.
  const load = (id: string, f: File | null) => {
    setPreview(null);
    if (!id || !f || blockedFor(id)) return;
    look.mutate({ accountId: id, file: f }, { onSuccess: setPreview });
  };
  const news = preview?.rows.filter((r) => !r.duplicate && !r.outOfRange) ?? [];
  const canConfirm = !!preview && preview.errors.length === 0 && news.length > 0;

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        Subí el archivo de <span className="font-medium">tenencia de activos</span> que descargás
        del banco. Solo se importan plazos fijos.
      </p>

      <SelectField
        label="Cuenta de origen"
        value={accountId}
        onChange={(v) => {
          const id = v ?? '';
          setAccountId(id);
          load(id, file);
        }}
        placeholder="Elegí una cuenta"
        options={accounts.map((a) => ({
          value: a.id,
          label: `${a.emoji} ${a.name} (${a.currency})`,
        }))}
      />

      {account && bank && (
        <div className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Banco</span>
          <BankLogo slug={bank.slug} name={bank.name} />
          <span className="font-medium">{bank.name}</span>
        </div>
      )}
      {blocked && <p className="text-sm text-muted-foreground">{blocked}</p>}

      <div className="grid gap-2">
        <Label htmlFor="fd-file">Archivo (.xlsx)</Label>
        <Input
          id="fd-file"
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            const f = e.target.files?.[0] ?? null;
            setFile(f);
            load(accountId, f);
          }}
        />
      </div>

      {look.isPending && <p className="text-sm text-muted-foreground">Leyendo el archivo…</p>}
      {look.error && <p className="text-sm text-destructive">{look.error.message}</p>}

      {preview && (
        <div className="grid gap-3">
          {preview.errors.length > 0 && (
            <div className="grid gap-1 rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
              <p className="font-medium">No se va a crear nada hasta corregir el archivo:</p>
              <ul className="list-inside list-disc">
                {preview.errors.map((e) => (
                  <li key={`${e.line}-${e.message}`}>
                    {e.line ? `Fila ${e.line}: ` : ''}
                    {e.message}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <ImportRangeField range={preview.range} />
          {preview.rows.length > 0 && (
            <div className="overflow-x-auto rounded-lg border">
              <table className="w-full text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">Inicio</th>
                    <th className="px-3 py-2 font-medium">Vencimiento</th>
                    <th className="px-3 py-2 text-right font-medium">TNA</th>
                    <th className="px-3 py-2 text-right font-medium">Capital</th>
                    <th className="px-3 py-2 font-medium">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((r) => (
                    <tr key={r.line} className="border-t tabular-nums">
                      <td className="px-3 py-2">{formatDate(r.startDate)}</td>
                      <td className="px-3 py-2">{formatDate(r.maturityDate)}</td>
                      <td className="px-3 py-2 text-right">{Number(r.tna)}%</td>
                      <td className="px-3 py-2 text-right">
                        {formatMoney(r.principal, account?.currency ?? 'ARS')}
                      </td>
                      <td className="px-3 py-2 text-muted-foreground">
                        {r.outOfRange
                          ? 'Fuera del período'
                          : r.duplicate
                            ? 'Ya cargado'
                            : 'Se crea'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {preview.rows.length === 0 && preview.errors.length === 0 && (
            <p className="text-sm text-muted-foreground">El archivo no tiene plazos fijos.</p>
          )}
        </div>
      )}

      {confirm.error && <p className="text-sm text-destructive">{confirm.error.message}</p>}
      <DialogFooter>
        <Button
          disabled={!canConfirm || confirm.isPending}
          onClick={() => confirm.mutate(undefined, { onSuccess: onDone })}
        >
          {confirm.isPending
            ? 'Importando…'
            : `Crear ${news.length} plazo${news.length === 1 ? '' : 's'} fijo${news.length === 1 ? '' : 's'}`}
        </Button>
      </DialogFooter>
    </div>
  );
}
