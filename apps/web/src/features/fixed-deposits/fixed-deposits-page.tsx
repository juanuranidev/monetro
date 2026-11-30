import type { FixedDeposit, FixedDepositStatus } from '@monetro/shared';
import { CURRENCIES, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { PiggyBank, Plus, Upload } from 'lucide-react';
import { useMemo } from 'react';
import { Money } from '@/components/money';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatDate } from '@/lib/format';
import { fixedDepositsQuery } from '@/lib/queries';

/** Mismos colores que el detalle: vigente en esmeralda, vencido (pendiente de cobro) en ámbar. */
const STATUS: Record<FixedDepositStatus, { label: string; className: string }> = {
  vigente: { label: 'Vigente', className: 'bg-primary/15 text-primary' },
  vencido: { label: 'Vencido', className: 'bg-warning/15 text-warning' },
  cobrado: { label: 'Cobrado', className: 'bg-muted text-muted-foreground' },
};

const SIN_BANCO = 'sin-banco';

interface BankGroup {
  key: string;
  name: string;
  emoji: string;
  items: FixedDeposit[];
}

export function FixedDepositsPage() {
  const openDialog = useOpenDialog();
  const { data: deposits = [], isPending } = useQuery(fixedDepositsQuery);

  // Un grupo por banco. Las cuentas sin banco quedan al final.
  const groups = useMemo(() => {
    const byBank = new Map<string, BankGroup>();
    for (const d of deposits) {
      const key = d.bankId ?? SIN_BANCO;
      const group = byBank.get(key) ?? {
        key,
        name: d.bankName ?? 'Sin banco',
        emoji: d.bankEmoji ?? '🏦',
        items: [],
      };
      group.items.push(d);
      byBank.set(key, group);
    }
    return [...byBank.values()].sort((a, b) => {
      if (a.key === SIN_BANCO) return 1;
      if (b.key === SIN_BANCO) return -1;
      return a.name.localeCompare(b.name, 'es');
    });
  }, [deposits]);

  // Lo que sigue colocado (sin cobrar), por moneda. Lo cobrado ya no suma.
  const open = deposits.filter((d) => d.status !== 'cobrado');
  const totals = CURRENCIES.map((currency) => {
    const items = open.filter((d) => d.currency === currency);
    return {
      currency,
      capital: items.reduce((sum, d) => sum + Number(d.principal), 0),
      value: items.reduce((sum, d) => sum + Number(d.value), 0),
      count: items.length,
    };
  }).filter((t) => t.count > 0);

  return (
    <>
      <PageHeader
        title="Plazos fijos"
        description="Lo que tenés colocado, agrupado por banco y con la cuenta de la que sale."
        actions={
          deposits.length > 0 && (
            <>
              <Button
                variant="outline"
                onClick={() => openDialog({ kind: 'fixed-deposit-import' })}
              >
                <Upload /> Importar
              </Button>
              <Button onClick={() => openDialog({ kind: 'fixed-deposit' })}>
                <Plus /> Nuevo plazo fijo
              </Button>
            </>
          )
        }
      />

      {totals.length > 0 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {totals.map((t) => (
            <Card key={t.currency} className="gap-1 py-4">
              <CardContent className="grid gap-1">
                <span className="text-sm text-muted-foreground">
                  Valor a hoy en {LABELS.currency[t.currency].toLowerCase()}
                </span>
                <Money
                  amount={t.value}
                  currency={t.currency}
                  animate="always"
                  className="text-3xl font-semibold"
                />
                <span className="text-xs text-muted-foreground tabular-nums">
                  Capital colocado:{' '}
                  {t.capital.toLocaleString('es-AR', { maximumFractionDigits: 2 })} · {t.count}{' '}
                  {t.count === 1 ? 'plazo' : 'plazos'}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {isPending ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : deposits.length === 0 ? (
        <EmptyState
          icon={<PiggyBank />}
          title="Todavía no tenés plazos fijos"
          description="Cargá uno a mano o importá la tenencia de tu banco. Sale de una cuenta bancaria y no cuenta en las estadísticas."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                variant="outline"
                onClick={() => openDialog({ kind: 'fixed-deposit-import' })}
              >
                <Upload /> Importar
              </Button>
              <Button onClick={() => openDialog({ kind: 'fixed-deposit' })}>
                <Plus /> Nuevo plazo fijo
              </Button>
            </div>
          }
        />
      ) : (
        <div className="grid gap-5">
          {groups.map((group) => (
            <Card key={group.key} className="gap-0 py-0">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                <p className="font-medium">
                  <span aria-hidden className="mr-2">
                    {group.emoji}
                  </span>
                  {group.name}
                </p>
                <span className="text-xs text-muted-foreground">
                  {group.items.length} {group.items.length === 1 ? 'plazo' : 'plazos'}
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm sm:min-w-[720px]">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Cuenta asignada</th>
                      <th className="hidden px-4 py-2 font-medium sm:table-cell">Inicio</th>
                      <th className="px-4 py-2 font-medium">Vence</th>
                      <th className="px-4 py-2 text-right font-medium">TNA</th>
                      <th className="px-4 py-2 text-right font-medium">Capital</th>
                      <th className="px-4 py-2 text-right font-medium">Valor a hoy</th>
                      <th className="px-4 py-2 font-medium">Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.items.map((d) => (
                      <tr
                        key={d.id}
                        className="cursor-pointer border-t transition-colors hover:bg-muted/40"
                        onClick={() => openDialog({ kind: 'fixed-deposit-detail', deposit: d })}
                      >
                        <td className="px-4 py-3">
                          <span className="mr-1.5" aria-hidden>
                            {d.accountEmoji}
                          </span>
                          {d.accountName}
                          {d.label && (
                            <span className="ml-2 text-xs text-muted-foreground">{d.label}</span>
                          )}
                        </td>
                        <td className="hidden px-4 py-3 tabular-nums sm:table-cell">
                          {formatDate(d.startDate)}
                        </td>
                        <td className="px-4 py-3 tabular-nums">{formatDate(d.maturityDate)}</td>
                        <td className="px-4 py-3 text-right tabular-nums">{Number(d.tna)}%</td>
                        <td className="px-4 py-3 text-right">
                          <Money amount={d.principal} currency={d.currency} />
                        </td>
                        <td className="px-4 py-3 text-right">
                          {d.status === 'cobrado' ? (
                            <span className="text-muted-foreground">—</span>
                          ) : (
                            <Money amount={d.value} currency={d.currency} />
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[d.status].className}`}
                          >
                            {STATUS[d.status].label}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
