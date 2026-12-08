import type { FixedDeposit, FixedDepositStatus } from '@monetro/shared';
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
import { Card } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Skeleton } from '@/components/ui/skeleton';
import { TableSkeleton } from '@/components/table-skeleton';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import { formatDate, formatMoney } from '@/lib/format';
import { useLastCount } from '@/lib/last-count';
import { dollarRateQuery, fixedDepositsQuery, settingsQuery, useApiMutation } from '@/lib/queries';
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
  const { data: settings } = useQuery(settingsQuery);
  const skeletonRows = useLastCount('monetro.fixed-deposits.count', isPending, deposits.length, 3);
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
  // Todo en pesos (los plazos en dólares se convierten con la venta del día) y ese total en dólares.
  // Se suma en centavos para no arrastrar errores de punto flotante.
  const inPesos = (d: FixedDeposit, amount: string) =>
    Math.round(Number(amount) * 100 * (d.currency === 'USD' ? (rate ?? 0) : 1));
  const counted = open.filter((d) => d.currency === 'ARS' || rate !== null);
  const valuePesos = counted.reduce((sum, d) => sum + inPesos(d, d.value), 0) / 100;
  const capitalPesos = counted.reduce((sum, d) => sum + inPesos(d, d.principal), 0) / 100;
  // Lo ganado va aparte del valor: según la preferencia, puede no estar sumado en él.
  const interestPesos = counted.reduce((sum, d) => sum + inPesos(d, d.interest), 0) / 100;
  const includesInterest = settings?.includeAccruedInterest ?? true;
  const valueDollars = rate ? valuePesos / rate : null;
  const hasTotals = open.length > 0;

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

      {hasTotals && (
        <div
          data-tutorial="fixed-totals"
          className="mb-8 grid divide-y overflow-hidden rounded-xl bg-muted/30 ring-1 ring-border sm:grid-cols-2 sm:divide-x sm:divide-y-0"
        >
          <section aria-label="Valor a hoy en pesos" className="grid gap-1.5 px-5 py-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              Valor a hoy
              <span className="rounded-md bg-background px-1.5 py-0.5 text-xs font-medium tracking-normal ring-1 ring-border">
                ARS
              </span>
            </h2>
            <Tooltip>
              <TooltipTrigger asChild>
                <button type="button" className="w-fit cursor-help text-left">
                  <Money amount={valuePesos} currency="ARS" className="text-3xl font-semibold" />
                </button>
              </TooltipTrigger>
              <TooltipContent className="grid gap-1.5 tabular-nums">
                <span className="flex justify-between gap-6">
                  <span>Capital colocado</span>
                  <Money amount={capitalPesos.toFixed(2)} currency="ARS" />
                </span>
                <span className="flex justify-between gap-6">
                  <span>Ganancia acumulada{includesInterest ? '' : ' (no suma)'}</span>
                  <Money amount={interestPesos.toFixed(2)} currency="ARS" signed />
                </span>
              </TooltipContent>
            </Tooltip>
            <span className="text-xs text-muted-foreground">
              {includesInterest ? 'Capital más intereses devengados' : 'Solo capital colocado'}
            </span>
          </section>
          <section aria-label="Equivalente en dólares" className="grid gap-1.5 px-5 py-4">
            <h2 className="flex items-center gap-2 text-xs font-semibold text-muted-foreground">
              Equivalente
              <span className="rounded-md bg-background px-1.5 py-0.5 text-xs font-medium tracking-normal ring-1 ring-border">
                USD
              </span>
            </h2>
            {valueDollars === null ? (
              <span className="text-3xl font-semibold text-muted-foreground">—</span>
            ) : (
              <Money amount={valueDollars} currency="USD" className="text-3xl font-semibold" />
            )}
            <span className="text-xs text-muted-foreground">
              {rate
                ? `Dólar venta de hoy: ${formatMoney(dollar?.sell ?? '0', 'ARS')}`
                : 'Falta la cotización para calcularlo'}
            </span>
          </section>
        </div>
      )}

      {isPending ? (
        <>
          <Skeleton className="mb-4 h-8 w-56 rounded-lg" />
          <TableSkeleton
            rows={skeletonRows}
            rowHeight={45}
            columns={[
              { label: 'Cuenta asignada', width: 'w-40' },
              { label: 'Inicio', width: 'w-20', desktopOnly: true },
              { label: 'Vence', width: 'w-20' },
              { label: 'TNA', width: 'w-10', right: true },
              { label: 'Capital', width: 'w-24', right: true },
              { label: 'Valor a hoy', width: 'w-24', right: true },
              { label: 'Estado', width: 'w-16' },
              { label: '', width: '' },
            ]}
          />
        </>
      ) : deposits.length === 0 ? (
        <EmptyState
          icon={<PiggyBank />}
          title="Todavía no tenés plazos fijos"
          description="Cargá uno a mano o importá la tenencia de tu banco."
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
