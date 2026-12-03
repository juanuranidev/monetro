import type { FixedDeposit, FixedDepositStatus } from '@monetro/shared';
import { CURRENCIES, LABELS } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Coins, Eye, MoreHorizontal, PiggyBank, Plus, Trash2, Upload } from '@/components/icons';
import { useMemo, useState } from 'react';
import { Money } from '@/components/money';
import { EmptyState, PageHeader } from '@/components/page-header';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { dollarRateQuery, fixedDepositsQuery, useApiMutation } from '@/lib/queries';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

/** Mismos colores que el detalle: vigente en esmeralda, vencido (pendiente de cobro) en ámbar. */
const STATUS: Record<FixedDepositStatus, { label: string; className: string }> = {
  vigente: { label: 'Vigente', className: 'bg-primary/15 text-primary' },
  vencido: { label: 'Vencido', className: 'bg-warning/15 text-warning' },
  cobrado: { label: 'Cobrado', className: 'bg-muted text-muted-foreground' },
};

const REFRESH = [['fixed-deposits'], ['balances'], ['transactions'], ['dashboard']];

export function FixedDepositsPage() {
  const openDialog = useOpenDialog();
  const { data: deposits = [], isPending } = useQuery(fixedDepositsQuery);
  const { data: dollar } = useQuery(dollarRateQuery);
  const rate = dollar?.sell ? Number(dollar.sell) : null;
  const [toDelete, setToDelete] = useState<FixedDeposit | null>(null);
  const [view, setView] = useState<'activos' | 'cobrados'>('activos');
  const remove = useApiMutation(
    (id: string) => api(`/fixed-deposits/${id}`, { method: 'DELETE' }),
    REFRESH,
    'Plazo fijo eliminado',
  );

  // Activos: vigentes y vencidos sin cobrar. Cobrados: el historial. Cada pestaña es una tabla.
  const visible = deposits.filter((d) =>
    view === 'cobrados' ? d.status === 'cobrado' : d.status !== 'cobrado',
  );
  const counts = {
    activos: deposits.filter((d) => d.status !== 'cobrado').length,
    cobrados: deposits.filter((d) => d.status === 'cobrado').length,
  };

  // Ordenada por banco (sin banco al final) y después por vencimiento.
  const sorted = useMemo(
    () =>
      [...visible].sort((a, b) => {
        const bankA = a.bankName ?? '￿';
        const bankB = b.bankName ?? '￿';
        if (bankA !== bankB) return bankA.localeCompare(bankB, 'es');
        return a.maturityDate.localeCompare(b.maturityDate);
      }),
    [visible],
  );

  // Lo que sigue colocado (sin cobrar), por moneda. Lo cobrado ya no suma.
  const open = deposits.filter((d) => d.status !== 'cobrado');
  const totals = CURRENCIES.map((currency) => {
    const items = open.filter((d) => d.currency === currency);
    const cents = (pick: (d: FixedDeposit) => string) =>
      items.reduce((sum, d) => sum + Math.round(Number(pick(d)) * 100), 0) / 100;
    return {
      currency,
      capital: cents((d) => d.principal),
      value: cents((d) => d.value),
      count: items.length,
    };
  }).filter((t) => t.count > 0);

  // Equivalente del valor de hoy en la otra moneda, con la venta del dólar de hoy.
  const equivalent = (t: (typeof totals)[number]) => {
    if (rate === null) return null;
    return t.currency === 'ARS'
      ? formatMoney((t.value / rate).toFixed(2), 'USD')
      : formatMoney((t.value * rate).toFixed(2), 'ARS');
  };

  return (
    <>
      <PageTutorial tutorial="plazos-fijos" />
      <PageHeader
        title="Plazos fijos"
        description="Lo que tenés colocado, con el banco y la cuenta de la que sale."
        actions={
          deposits.length > 0 && (
            <>
              <Button
                variant="outline"
                onClick={() => openDialog({ kind: 'fixed-deposit-import' })}
              >
                <Upload /> Importar
              </Button>
              <Button
                data-tutorial="fixed-new"
                onClick={() => openDialog({ kind: 'fixed-deposit' })}
              >
                <Plus /> Nuevo plazo fijo
              </Button>
            </>
          )
        }
      />

      {totals.length > 0 && (
        <div data-tutorial="fixed-totals" className="mb-6 grid gap-3 sm:grid-cols-2">
          {totals.map((t) => (
            <Card key={t.currency} className="gap-1 py-4">
              <CardContent className="grid gap-1">
                <span className="text-sm text-muted-foreground">
                  Valor a hoy en {LABELS.currency[t.currency].toLowerCase()}
                </span>
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button type="button" className="w-fit cursor-help text-left">
                      <Money
                        amount={t.value}
                        currency={t.currency}
                        className="text-3xl font-semibold"
                      />
                    </button>
                  </TooltipTrigger>
                  <TooltipContent className="grid gap-1.5 tabular-nums">
                    <span className="flex justify-between gap-6">
                      <span>Capital colocado (invertido)</span>
                      <Money amount={t.capital.toFixed(2)} currency={t.currency} />
                    </span>
                    <span className="flex justify-between gap-6">
                      <span>Ganancia acumulada</span>
                      <Money
                        amount={(t.value - t.capital).toFixed(2)}
                        currency={t.currency}
                        signed
                      />
                    </span>
                    <span className="mt-1 flex justify-between gap-6 border-t pt-1.5 font-medium">
                      <span>Valor a hoy</span>
                      <Money amount={t.value.toFixed(2)} currency={t.currency} />
                    </span>
                  </TooltipContent>
                </Tooltip>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {equivalent(t) !== null
                    ? `≈ ${equivalent(t)} al dólar venta de hoy (${formatMoney(dollar?.sell ?? '0', 'ARS')})`
                    : 'Falta la cotización del dólar para el equivalente'}
                </span>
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
              <Button
                data-tutorial="fixed-new"
                onClick={() => openDialog({ kind: 'fixed-deposit' })}
              >
                <Plus /> Nuevo plazo fijo
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <Tabs
            data-tutorial="fixed-tabs"
            value={view}
            onValueChange={(v) => setView(v as 'activos' | 'cobrados')}
            className="mb-4"
          >
            <TabsList>
              <TabsTrigger value="activos">Activos ({counts.activos})</TabsTrigger>
              <TabsTrigger value="cobrados">Cobrados ({counts.cobrados})</TabsTrigger>
            </TabsList>
          </Tabs>
          {sorted.length === 0 ? (
            <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
              {view === 'cobrados'
                ? 'Todavía no cobraste ningún plazo fijo.'
                : 'No hay plazos fijos activos. Los cobrados están en la otra pestaña.'}
            </p>
          ) : (
            <Card data-tutorial="fixed-list" className="gap-0 py-0">
              <div className="overflow-x-auto">
                <table className="w-full whitespace-nowrap text-sm sm:min-w-[860px]">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-2 font-medium">Cuenta asignada</th>
                      <th className="hidden px-4 py-2 font-medium md:table-cell">Inicio</th>
                      <th className="px-4 py-2 font-medium">Vence</th>
                      <th className="px-4 py-2 text-right font-medium">TNA</th>
                      <th className="px-4 py-2 text-right font-medium">Capital</th>
                      <th className="px-4 py-2 text-right font-medium">Valor a hoy</th>
                      <th className="px-4 py-2 font-medium">Estado</th>
                      <th className="w-12 px-2 py-2" aria-label="Acciones" />
                    </tr>
                  </thead>
                  <tbody>
                    {sorted.map((d) => (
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
                        <td className="hidden px-4 py-3 tabular-nums md:table-cell">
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
                        {/* El menú vive dentro de la fila: sus clics no abren el detalle. */}
                        <td className="px-2 py-3" onClick={(e) => e.stopPropagation()}>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label="Acciones del plazo fijo"
                              >
                                <MoreHorizontal />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="min-w-44 whitespace-nowrap">
                              {d.status !== 'cobrado' && (
                                <DropdownMenuItem
                                  onSelect={() =>
                                    openDialog({ kind: 'fixed-deposit-settle', deposit: d })
                                  }
                                >
                                  <Coins /> Cobrar ganancias
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem
                                onSelect={() =>
                                  openDialog({ kind: 'fixed-deposit-detail', deposit: d })
                                }
                              >
                                <Eye /> Ver detalle
                              </DropdownMenuItem>
                              <DropdownMenuSeparator />
                              <DropdownMenuItem
                                variant="destructive"
                                onSelect={() => setToDelete(d)}
                              >
                                <Trash2 /> Eliminar
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      <AlertDialog open={toDelete !== null} onOpenChange={(open) => !open && setToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar el plazo fijo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borran el plazo fijo y sus movimientos. No se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>No, volver</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={() => {
                if (toDelete) remove.mutate(toDelete.id);
                setToDelete(null);
              }}
            >
              Sí, eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
