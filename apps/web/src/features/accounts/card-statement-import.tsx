import type { Currency, StatementOperation, StatementPreview } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { ImportRangeField } from '@/components/import-range-field';
import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';
import { currentMonth, formatDate, formatMoney } from '@/lib/format';
import { accountsQuery, cardsQuery, useApiMutation } from '@/lib/queries';

const REFRESH = [['transactions'], ['balances'], ['dashboard'], ['credit-cards'], ['accounts']];

const KIND_LABEL: Record<StatementOperation['kind'], string> = {
  add: 'Agregar',
  update: 'Corregir',
  keep: 'Igual',
  missing: 'No está en el resumen',
};

const CHANGE_LABEL: Record<string, string> = {
  monto: 'monto',
  fecha: 'fecha',
  descripción: 'descripción',
  estado: 'confirmar',
};

/**
 * Carga de un resumen de tarjeta: el usuario sube el Excel del banco, ve qué se agrega, corrige o
 * marca, elige qué borrar de lo que no está en el resumen, y confirma. Nada se escribe hasta
 * "Aplicar cambios"; la API vuelve a leer el archivo al aplicar.
 */
export function CardStatementImport({ cardId, onDone }: { cardId: string; onDone: () => void }) {
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: accounts = [] } = useQuery(accountsQuery);
  const card = cards.find((c) => c.id === cardId);
  const account = accounts.find((a) => a.id === card?.accountId);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const [removeIds, setRemoveIds] = useState<string[]>([]);
  // Pagos sin movimiento que el usuario marcó para crear (por defecto, ninguno).
  const [createKeys, setCreateKeys] = useState<string[]>([]);

  const body = (withRemove: boolean) => {
    const form = new FormData();
    form.append('file', file!);
    // v1: solo el mes actual. Otros períodos se habilitan cuando se agreguen al componente.
    form.append('range', JSON.stringify({ mode: 'month', month: currentMonth() }));
    if (withRemove) {
      form.append('removeIds', JSON.stringify(removeIds));
      form.append('createPayments', JSON.stringify(createKeys));
    }
    return form;
  };

  const look = useApiMutation(
    () => api<StatementPreview>('/card-statements/preview', { method: 'POST', body: body(false) }),
    [],
  );
  const apply = useApiMutation(
    () => api('/card-statements/apply', { method: 'POST', body: body(true) }),
    REFRESH,
    'Resumen cargado',
  );

  const reset = () => {
    setPreview(null);
    setRemoveIds([]);
    setCreateKeys([]);
  };
  const changes = preview?.operations.filter((o) => o.kind !== 'keep') ?? [];
  const same = preview?.operations.filter((o) => o.kind === 'keep').length ?? 0;
  const payments = preview?.payments.filter((p) => !p.exists) ?? [];
  const currency: Currency = account?.currency ?? 'ARS';

  return (
    <div className="grid gap-5">
      <p className="text-sm text-muted-foreground">
        Subí el Excel del resumen de {card?.name ?? 'la tarjeta'}. Monetro compara cada consumo con
        el resumen y te muestra qué cambia antes de aplicarlo.
      </p>

      <div className="grid gap-2">
        <Label htmlFor="cs-file">Resumen (.xlsx)</Label>
        <Input
          id="cs-file"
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
          disabled={!file || look.isPending}
          onClick={() => look.mutate(undefined, { onSuccess: setPreview })}
        >
          {look.isPending ? 'Leyendo…' : 'Ver cambios'}
        </Button>
      </div>
      {look.error && <p className="text-sm text-destructive">{look.error.message}</p>}

      {preview && (
        <div className="grid gap-4">
          <div className="grid grid-cols-2 gap-3 text-sm tabular-nums sm:grid-cols-4">
            <Stat label="Cierre" value={formatDate(preview.statement.closingDate)} />
            <Stat label="Vencimiento" value={formatDate(preview.statement.dueDate)} />
            <Stat
              label="Consumos del resumen"
              value={formatMoney(preview.statement.cardTotalPesos, 'ARS')}
            />
            <Stat
              label="Total a pagar"
              value={formatMoney(preview.statement.totalPayable, 'ARS')}
            />
          </div>

          <ImportRangeField range={preview.range} />
          {preview.outOfRange > 0 && (
            <p className="text-sm text-muted-foreground">
              {preview.outOfRange} consumos o pagos quedan fuera del período y no se importan.
            </p>
          )}

          {preview.warnings.length > 0 && (
            <div className="grid gap-1 rounded-lg border border-destructive/40 p-3 text-sm text-destructive">
              <p className="font-medium">
                {preview.canApply
                  ? 'Revisá antes de aplicar:'
                  : 'No se aplica nada hasta corregirlo:'}
              </p>
              <ul className="list-inside list-disc">
                {preview.warnings.map((w) => (
                  <li key={w}>{w}</li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid gap-2">
            <p className="text-sm font-medium">
              {changes.length === 0 ? 'Nada cambia' : `${changes.length} cambios`}
              <span className="font-normal text-muted-foreground">
                {' '}
                · {same} consumos ya están iguales
              </span>
            </p>
            {changes.length > 0 && (
              <div className="overflow-x-auto rounded-lg border">
                <table className="w-full text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">Acción</th>
                      <th className="px-3 py-2 font-medium">Consumo</th>
                      <th className="px-3 py-2 text-right font-medium">Monto</th>
                      <th className="hidden px-3 py-2 font-medium sm:table-cell">Fecha</th>
                      <th className="px-3 py-2 font-medium">Borrar</th>
                    </tr>
                  </thead>
                  <tbody>
                    {changes.map((op) => (
                      <OperationRow
                        key={`${op.kind}-${op.transactionId ?? op.line?.description}-${op.line?.occurredAt}-${op.line?.amount}`}
                        op={op}
                        currency={currency}
                        checked={!!op.transactionId && removeIds.includes(op.transactionId)}
                        onToggle={(id, on) =>
                          setRemoveIds((ids) => (on ? [...ids, id] : ids.filter((x) => x !== id)))
                        }
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {payments.length > 0 && (
            <div className="grid gap-1 text-sm">
              <p className="font-medium">Pago del resumen sin movimiento en la cuenta</p>
              {payments.map((p) => {
                const key = `${p.occurredAt}|${p.amount}`;
                return (
                  <label
                    key={key}
                    className="flex items-center gap-2 tabular-nums text-muted-foreground"
                  >
                    <Checkbox
                      checked={createKeys.includes(key)}
                      onCheckedChange={(on) =>
                        setCreateKeys((ks) => (on ? [...ks, key] : ks.filter((k) => k !== key)))
                      }
                    />
                    Crear: {formatDate(p.occurredAt)} · sale de la cuenta{' '}
                    {formatMoney(p.amount, 'ARS')}
                  </label>
                );
              })}
            </div>
          )}

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onDone}>
              Cancelar
            </Button>
            <Button
              disabled={!preview.canApply || apply.isPending}
              onClick={() =>
                apply.mutate(undefined, {
                  onSuccess: onDone,
                })
              }
            >
              {apply.isPending ? 'Aplicando…' : 'Aplicar cambios'}
            </Button>
          </div>
          {apply.error && <p className="text-sm text-destructive">{apply.error.message}</p>}
        </div>
      )}
    </div>
  );
}

function OperationRow({
  op,
  currency,
  checked,
  onToggle,
}: {
  op: StatementOperation;
  currency: Currency;
  checked: boolean;
  onToggle: (id: string, on: boolean) => void;
}) {
  const shown = op.line ?? op.current;
  const cur = op.line?.currency ?? op.current?.currency ?? currency;
  const amount = op.line?.amount ?? op.current?.amount ?? '0';
  const day = op.line?.occurredAt ?? op.current?.day ?? '';
  const description = op.line?.description ?? op.current?.description ?? '';
  const detail =
    op.kind === 'update'
      ? `Hoy: ${op.current?.description} · ${formatMoney(op.current?.amount ?? '0', cur)} · ${formatDate(op.current?.day ?? '')}`
      : null;
  return (
    <tr className="border-t align-top">
      <td className="px-3 py-2">
        <span className="font-medium">{KIND_LABEL[op.kind]}</span>
        {op.kind === 'update' && (
          <span className="block text-xs text-muted-foreground">
            {op.changes.map((c) => CHANGE_LABEL[c] ?? c).join(', ')}
          </span>
        )}
        {op.kind === 'missing' && op.alreadyPending && (
          <span className="block text-xs text-muted-foreground">ya pendiente</span>
        )}
      </td>
      <td className="px-3 py-2">
        {description}
        {detail && <span className="block text-xs text-muted-foreground">{detail}</span>}
      </td>
      <td className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
        {shown ? formatMoney(amount, cur) : '—'}
      </td>
      <td className="hidden px-3 py-2 whitespace-nowrap tabular-nums sm:table-cell">
        {day ? formatDate(day) : '—'}
      </td>
      <td className="px-3 py-2">
        {op.kind === 'missing' && op.transactionId && (
          <input
            type="checkbox"
            aria-label="Borrar este movimiento"
            checked={checked}
            onChange={(e) => onToggle(op.transactionId!, e.target.checked)}
          />
        )}
      </td>
    </tr>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}
