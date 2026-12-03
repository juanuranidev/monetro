import type { Rule } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowUpDown,
  Eye,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Wand2,
  Workflow,
} from '@/components/icons';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, PageHeader } from '@/components/page-header';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TableSkeleton } from '@/components/table-skeleton';
import { Switch } from '@/components/ui/switch';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { PageTutorial } from '@/features/tutorial/page-tutorial';
import { api } from '@/lib/api';
import { useLastCount } from '@/lib/last-count';
import {
  accountsQuery,
  cardsQuery,
  categoriesQuery,
  rulesQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';
import { describeAction, describeCondition, describeRule, type Lookups } from './describe';
import { RulePriorityDialog } from './rules-priority-dialog';

export function RulesPage() {
  const openDialog = useOpenDialog();
  const [priorityOpen, setPriorityOpen] = useState(false);
  const { data: rules = [], isPending } = useQuery(rulesQuery);
  const skeletonRows = useLastCount('monetro.rules.count', isPending, rules.length, 3);
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const lookups: Lookups = { accounts, cards, categories };

  return (
    <>
      <PageTutorial tutorial="reglas" />
      <PageHeader
        title="Reglas"
        description="Ordenan tus movimientos solas: se aplican a lo que cargás y a lo que llega por mail."
        actions={
          <>
            {rules.length > 1 && (
              <Button variant="outline" onClick={() => setPriorityOpen(true)}>
                <ArrowUpDown /> Ordenar prioridad
              </Button>
            )}
            <Button data-tutorial="rules-new" onClick={() => openDialog({ kind: 'rule' })}>
              <Plus /> Nueva regla
            </Button>
          </>
        }
      />

      {isPending ? (
        <TableSkeleton
          rows={skeletonRows}
          rowHeight={44}
          columns={[
            { label: 'Prioridad', width: 'w-8' },
            { label: 'Regla', width: 'w-32' },
            { label: 'Condiciones', width: 'w-40' },
            { label: 'Acciones', width: 'w-32' },
            { label: 'Estado', width: 'w-16' },
            { label: '', width: '' },
          ]}
        />
      ) : rules.length === 0 ? (
        <EmptyState
          icon={<Workflow />}
          title="Creá tu primera regla"
          description="Por ejemplo: si la descripción contiene «UBER», asignar la categoría Transporte."
          action={
            <Button onClick={() => openDialog({ kind: 'rule' })}>
              <Plus /> Nueva regla
            </Button>
          }
        />
      ) : (
        <>
          <Card data-tutorial="rules-list" className="gap-0 overflow-hidden py-0">
            <Table className="max-md:min-w-[760px]">
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead className="pl-5">Prioridad</TableHead>
                  <TableHead>Regla</TableHead>
                  <TableHead>Condiciones</TableHead>
                  <TableHead>Acciones</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {rules.map((rule, i) => (
                  <RuleRow
                    key={rule.id}
                    rule={rule}
                    position={i + 1}
                    lookups={lookups}
                    onPriority={() => setPriorityOpen(true)}
                  />
                ))}
              </TableBody>
            </Table>
          </Card>
          <p className="mt-3 text-xs text-muted-foreground">
            Se evalúan de arriba hacia abajo: si dos reglas asignan una categoría, gana la de más
            arriba. En lo que cargás a mano solo completan lo que dejaste vacío.
          </p>
        </>
      )}

      <RulePriorityDialog open={priorityOpen} onOpenChange={setPriorityOpen} />
    </>
  );
}

function RuleRow({
  rule,
  position,
  lookups,
  onPriority,
}: {
  rule: Rule;
  position: number;
  lookups: Lookups;
  onPriority: () => void;
}) {
  const openDialog = useOpenDialog();
  const [confirm, setConfirm] = useState<'delete' | 'apply' | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const summary = describeRule(rule, lookups);
  const toggle = useApiMutation(
    (enabled: boolean) => api(`/rules/${rule.id}`, { method: 'PATCH', body: { enabled } }),
    [['rules']],
  );
  const remove = useApiMutation(
    () => api(`/rules/${rule.id}`, { method: 'DELETE' }),
    [['rules']],
    'Regla borrada',
  );
  const apply = useApiMutation(
    () => api<{ updated: number }>(`/transactions/apply-rule/${rule.id}`, { method: 'POST' }),
    [['transactions'], ['balances']],
  );

  return (
    <>
      <TableRow className={cn(!rule.enabled && 'text-muted-foreground')}>
        <TableCell className="pl-5">
          <span className="flex items-center gap-2">
            <span className="w-5 text-center tabular-nums">{position}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Ordenar la prioridad de ${rule.name}`}
              onClick={onPriority}
            >
              <ArrowUpDown />
            </Button>
          </span>
        </TableCell>
        <TableCell className={cn('whitespace-normal font-medium', !rule.enabled && 'opacity-60')}>
          {rule.name}
        </TableCell>
        <TableCell className="whitespace-normal text-muted-foreground">
          {summary.when.replace(/^Si /, '')}
        </TableCell>
        <TableCell className="whitespace-normal">{summary.then}</TableCell>
        <TableCell>
          <span className="flex items-center gap-2">
            <Switch
              checked={rule.enabled}
              onCheckedChange={(v) => toggle.mutate(v)}
              aria-label={rule.enabled ? `Desactivar ${rule.name}` : `Activar ${rule.name}`}
            />
            <span className="text-sm">{rule.enabled ? 'Activa' : 'Apagada'}</span>
          </span>
        </TableCell>
        <TableCell className="pr-3">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" aria-label={`Acciones de ${rule.name}`}>
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-max min-w-56 whitespace-nowrap">
              <DropdownMenuItem onSelect={() => setDetailOpen(true)}>
                <Eye /> Ver detalle
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => openDialog({ kind: 'rule', rule })}>
                <Pencil /> Editar
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setConfirm('apply')}>
                <Wand2 /> Aplicar a movimientos existentes
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setConfirm('delete')}>
                <Trash2 /> Borrar
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </TableCell>
      </TableRow>
      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{rule.name}</DialogTitle>
            <DialogDescription>
              {rule.enabled ? 'Activa' : 'Apagada'} · prioridad {position}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 text-sm">
            <div className="grid gap-1.5">
              <span className="font-medium">
                Cuando {rule.match === 'all' ? 'se cumplen todas' : 'se cumple alguna'}
              </span>
              <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
                {rule.conditions.map((c, i) => (
                  <li key={i}>{describeCondition(c, lookups)}</li>
                ))}
              </ul>
            </div>
            <div className="grid gap-1.5">
              <span className="font-medium">Entonces</span>
              <ul className="grid list-disc gap-1 pl-5 text-muted-foreground">
                {rule.actions.map((a, i) => (
                  <li key={i}>{describeAction(a, lookups)}</li>
                ))}
              </ul>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm === 'delete'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`¿Borrar «${rule.name}»?`}
        description="Los movimientos que ya ordenó quedan como están."
        onConfirm={() => remove.mutateAsync(undefined)}
      />
      <ConfirmDialog
        open={confirm === 'apply'}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={`¿Aplicar «${rule.name}» a todos tus movimientos?`}
        description="Cambia la categoría y la descripción de los que coinciden, aunque ya las tuvieran. No se puede deshacer."
        confirmLabel="Aplicar"
        onConfirm={async () => {
          const { updated } = await apply.mutateAsync(undefined);
          toast.success(
            updated === 1 ? '1 movimiento actualizado' : `${updated} movimientos actualizados`,
          );
        }}
      />
    </>
  );
}
