import type { FixedDepositImportPreview } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { DialogFooter } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { SelectField } from '@/components/select-field';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { accountsQuery, banksQuery, useApiMutation } from '@/lib/queries';

const REFRESH = [['fixed-deposits'], ['balances'], ['transactions'], ['dashboard']];

/**
 * Importación explícita: el usuario sube el archivo de tenencia de Santander, ve qué se va a crear
 * y confirma. La API vuelve a leer el archivo en cada paso; si una fila no se lee, no crea nada.
 */
export function FixedDepositImport({ onDone }: { onDone: () => void }) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: banks = [] } = useQuery(banksQuery);
  // Primero el banco: solo los que tienen plantilla de plazos fijos.
  const processable = banks.filter((b) => b.fixedDepositImport);
  const [bankId, setBankId] = useState<string>('');
  const [accountId, setAccountId] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<FixedDepositImportPreview | null>(null);

  const body = () => {
    const form = new FormData();
    form.append('bankId', bankId);
    form.append('accountId', accountId);
    form.append('file', file!);
    return form;
  };

  const look = useApiMutation(
    () => api<FixedDepositImportPreview>('/fixed-deposits/import/preview', { method: 'POST', body: body() }),
    [],
  );
  const confirm = useApiMutation(
    () => api<{ created: number; skipped: number }>('/fixed-deposits/import', { method: 'POST', body: body() }),
    REFRESH,
    'Plazos fijos importados',
  );

  const reset = () => setPreview(null);
  const news = preview?.rows.filter((r) => !r.duplicate) ?? [];
  const canConfirm = !!preview && preview.errors.length === 0 && news.length > 0;
  const account = accounts.find((a) => a.id === accountId);
  const bankAccounts = accounts.filter((a) => a.bankId === bankId);

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        Subí el archivo de <span className="font-medium">tenencia de activos</span> que descargás del
        banco. Solo se importan plazos fijos.
      </p>

      <SelectField
        label="Banco"
        value={bankId}
        onChange={(v) => {
          setBankId(v ?? '');
          setAccountId('');
          reset();
        }}
        placeholder="Elegí un banco disponible"
        options={processable.map((b) => ({ value: b.id, label: `${b.emoji} ${b.name}` }))}
      />
      {bankId && bankAccounts.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Todavía no tenés una cuenta de ese banco. Creala primero.
        </p>
      )}

      <SelectField
        label="Cuenta de origen"
        value={accountId}
        onChange={(v) => {
          setAccountId(v ?? '');
          reset();
        }}
        placeholder="Elegí una cuenta de ese banco"
        options={bankAccounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name} (${a.currency})` }))}
        disabled={!bankId}
      />

      <div className="grid gap-2">
        <Label htmlFor="fd-file">Archivo (.xlsx)</Label>
        <Input
          id="fd-file"
          type="file"
          accept=".xlsx"
          onChange={(e) => {
            setFile(e.target.files?.[0] ?? null);
            reset();
          }}
        />
      </div>

      <div className="flex justify-end">
        <Button
          variant="outline"
          disabled={!bankId || !accountId || !file || look.isPending}
          onClick={() => look.mutate(undefined, { onSuccess: setPreview })}
        >
          {look.isPending ? 'Leyendo…' : 'Ver qué se va a crear'}
        </Button>
      </div>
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
                        {r.duplicate ? 'Ya cargado' : 'Se crea'}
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
