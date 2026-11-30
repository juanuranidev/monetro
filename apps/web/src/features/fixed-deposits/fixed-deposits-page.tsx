import type { FixedDeposit, FixedDepositStatus } from '@monetro/shared';
import { CURRENCIES, type Currency, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { PiggyBank, Plus, Upload } from 'lucide-react';
import { useMemo } from 'react';
import { Money } from '@/components/money';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { formatDate } from '@/lib/format';
import { accountsQuery, balancesQuery, banksQuery, fixedDepositsQuery } from '@/lib/queries';

/** Mismos colores que el detalle: vigente en esmeralda, vencido (pendiente de cobro) en ámbar. */
const STATUS: Record<FixedDepositStatus, { label: string; className: string }> = {
  vigente: { label: 'Vigente', className: 'bg-primary/15 text-primary' },
  vencido: { label: 'Vencido', className: 'bg-warning/15 text-warning' },
  cobrado: { label: 'Cobrado', className: 'bg-muted text-muted-foreground' },
};

const SIN_BANCO = 'sin-banco';

/** Una fila de la tabla: un plazo fijo, o la cuenta bancaria misma (su saldo). */
interface Row {
  id: string;
  kind: 'plazo' | 'cuenta';
  name: string;
  emoji: string;
  accountId: string;
  currency: Currency;
  /** Valor a hoy. Null cuando un plazo ya se cobró. */
  value: string | null;
  deposit?: FixedDeposit;
}

interface BankGroup {
  key: string;
  name: string;
  emoji: string;
  rows: Row[];
}

export function FixedDepositsPage() {
  const openDialog = useOpenDialog();
  const navigate = useNavigate();
  const { data: deposits = [], isPending: loadingDeposits } = useQuery(fixedDepositsQuery);
  const { data: accounts = [], isPending: loadingAccounts } = useQuery(accountsQuery);
  const { data: banks = [] } = useQuery(banksQuery);
  const { data: balances = [] } = useQuery(balancesQuery);

  // Todo lo que tiene banco: plazos fijos y cuentas bancarias, agrupados por banco.
  const groups = useMemo(() => {
    const balanceOf = new Map(balances.map((b) => [b.accountId, b.balance]));
    const byBank = new Map<string, BankGroup>();
    const bankGroup = (key: string, name: string, emoji: string) => {
      const existing = byBank.get(key);
      if (existing) return existing;
      const created: BankGroup = { key, name, emoji, rows: [] };
      byBank.set(key, created);
      return created;
    };

    for (const a of accounts) {
      if (!a.bankId) continue;
      const bank = banks.find((b) => b.id === a.bankId);
      bankGroup(a.bankId, bank?.name ?? 'Banco', bank?.emoji ?? '🏦').rows.push({
        id: `cuenta-${a.id}`,
        kind: 'cuenta',
        name: a.name,
        emoji: a.emoji,
        accountId: a.id,
        currency: a.currency,
        value: balanceOf.get(a.id) ?? '0',
      });
    }
    for (const d of deposits) {
      const key = d.bankId ?? SIN_BANCO;
      bankGroup(key, d.bankName ?? 'Sin banco', d.bankEmoji ?? '🏦').rows.push({
        id: d.id,
        kind: 'plazo',
        name: d.accountName + (d.label ? ` · ${d.label}` : ''),
        emoji: d.accountEmoji,
        accountId: d.accountId,
        currency: d.currency,
        value: d.status === 'cobrado' ? null : d.value,
        deposit: d,
      });
    }

    return [...byBank.values()]
      .map((g) => ({
        ...g,
        rows: g.rows.sort((x, y) => Number(y.kind === 'cuenta') - Number(x.kind === 'cuenta')),
      }))
      .sort((a, b) => {
        if (a.key === SIN_BANCO) return 1;
        if (b.key === SIN_BANCO) return -1;
        return a.name.localeCompare(b.name, 'es');
      });
  }, [accounts, banks, deposits, balances]);

  // Total por moneda: plazos sin cobrar más saldos de cuentas bancarias.
  const totals = CURRENCIES.map((currency) => {
    const rows = groups.flatMap((g) => g.rows).filter((r) => r.currency === currency);
    const sum = (filter: (r: Row) => boolean) =>
      rows.filter(filter).reduce((acc, r) => acc + Number(r.value ?? 0), 0);
    return {
      currency,
      total: sum(() => true),
      deposits: sum((r) => r.kind === 'plazo'),
      accounts: sum((r) => r.kind === 'cuenta'),
      count: rows.length,
    };
  }).filter((t) => t.count > 0);

  const loading = loadingDeposits || loadingAccounts;
  const hasRows = groups.some((g) => g.rows.length > 0);

  return (
    <>
      <PageHeader
        title="Plazos fijos"
        description="Tus plazos fijos y cuentas bancarias, agrupados por banco y con la cuenta de la que salen."
        actions={
          <>
            <Button variant="outline" onClick={() => openDialog({ kind: 'fixed-deposit-import' })}>
              <Upload /> Importar
            </Button>
            <Button onClick={() => openDialog({ kind: 'fixed-deposit' })}>
              <Plus /> Nuevo plazo fijo
            </Button>
          </>
        }
      />

      {totals.length > 0 && (
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          {totals.map((t) => (
            <Card key={t.currency} className="gap-1 py-4">
              <CardContent className="grid gap-1">
                <span className="text-sm text-muted-foreground">
                  Total en {LABELS.currency[t.currency].toLowerCase()}
                </span>
                <Money amount={t.total} currency={t.currency} className="text-3xl font-semibold" />
                <span className="text-xs text-muted-foreground tabular-nums">
                  Plazos fijos:{' '}
                  {t.deposits.toLocaleString('es-AR', { maximumFractionDigits: 2 })} · Cuentas:{' '}
                  {t.accounts.toLocaleString('es-AR', { maximumFractionDigits: 2 })}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {loading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : !hasRows ? (
        <EmptyState
          icon={<PiggyBank />}
          title="Todavía no tenés plazos fijos"
          description="Cargá uno a mano o importá la tenencia de tu banco. Sale de una cuenta bancaria y no cuenta en las estadísticas."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant="outline" onClick={() => openDialog({ kind: 'fixed-deposit-import' })}>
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
          {groups
            .filter((g) => g.rows.length > 0)
            .map((group) => (
              <Card key={group.key} className="gap-0 py-0">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
                  <p className="font-medium">
                    <span aria-hidden className="mr-2">
                      {group.emoji}
                    </span>
                    {group.name}
                  </p>
                  <span className="text-xs text-muted-foreground">
                    {group.rows.length} {group.rows.length === 1 ? 'activo' : 'activos'}
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full whitespace-nowrap text-sm sm:min-w-[720px]">
                    <thead className="text-left text-xs text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 font-medium">Tipo</th>
                        <th className="px-4 py-2 font-medium">Cuenta</th>
                        <th className="hidden px-4 py-2 font-medium sm:table-cell">Inicio</th>
                        <th className="px-4 py-2 font-medium">Vence</th>
                        <th className="px-4 py-2 text-right font-medium">TNA</th>
                        <th className="px-4 py-2 text-right font-medium">Capital</th>
                        <th className="px-4 py-2 text-right font-medium">Valor a hoy</th>
                        <th className="px-4 py-2 font-medium">Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.rows.map((r) => {
                        const d = r.deposit;
                        const open = () =>
                          d
                            ? openDialog({ kind: 'fixed-deposit-detail', deposit: d })
                            : navigate({ to: '/cuentas/$accountId', params: { accountId: r.accountId } });
                        return (
                          <tr
                            key={r.id}
                            className="cursor-pointer border-t transition-colors hover:bg-muted/40"
                            onClick={open}
                          >
                            <td className="px-4 py-3 text-muted-foreground">
                              {r.kind === 'plazo' ? 'Plazo fijo' : 'Cuenta'}
                            </td>
                            <td className="px-4 py-3">
                              <span className="mr-1.5" aria-hidden>
                                {r.emoji}
                              </span>
                              {r.name}
                            </td>
                            <td className="hidden px-4 py-3 tabular-nums sm:table-cell">
                              {d ? formatDate(d.startDate) : '—'}
                            </td>
                            <td className="px-4 py-3 tabular-nums">
                              {d ? formatDate(d.maturityDate) : '—'}
                            </td>
                            <td className="px-4 py-3 text-right tabular-nums">
                              {d ? `${Number(d.tna)}%` : '—'}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {d ? (
                                <Money amount={d.principal} currency={d.currency} />
                              ) : (
                                <span className="text-muted-foreground">—</span>
                              )}
                            </td>
                            <td className="px-4 py-3 text-right">
                              {r.value === null ? (
                                <span className="text-muted-foreground">—</span>
                              ) : (
                                <Money amount={r.value} currency={r.currency} />
                              )}
                            </td>
                            <td className="px-4 py-3">
                              {d ? (
                                <span
                                  className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[d.status].className}`}
                                >
                                  {STATUS[d.status].label}
                                </span>
                              ) : (
                                <span className="rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">
                                  En cuenta
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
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
