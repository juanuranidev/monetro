import type { Rule } from '@monetro/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDown,
  ArrowUp,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  Wand2,
  Workflow,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { EmptyState, PageHeader } from '@/components/page-header';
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
import { Switch } from '@/components/ui/switch';
import { useOpenDialog } from '@/features/dialogs/dialogs';
import { api } from '@/lib/api';
import {
  accountsQuery,
  cardsQuery,
  categoriesQuery,
  rulesQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';
import { describeRule } from './describe';
import { PageTutorial } from '@/features/tutorial/page-tutorial';

export function RulesPage() {
  const openDialog = useOpenDialog();
  const queryClient = useQueryClient();
  const { data: rules = [], isPending } = useQuery(rulesQuery);
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const lookups = { accounts, cards, categories };

  const reorder = useApiMutation(
    (ids: string[]) => api<Rule[]>('/rules/order', { method: 'PUT', body: { ids } }),
    [['rules']],
  );
  const move = (index: number, delta: number) => {
    const ids = rules.map((r) => r.id);
    [ids[index], ids[index + delta]] = [ids[index + delta]!, ids[index]!];
    // Se muestra el orden nuevo al instante; si falla, la próxima lectura lo corrige.
    queryClient.setQueryData(
      rulesQuery.queryKey,
      ids.map((id) => rules.find((r) => r.id === id)!),
    );
    reorder.mutate(ids);
  };

  return (
    <>
      <PageTutorial tutorial="reglas" />
      <PageHeader
        title="Reglas"
        description="Ordenan tus movimientos solas: se aplican a lo que cargás y a lo que llega por mail."
        actions={
          <Button data-tutorial="rules-new" onClick={() => openDialog({ kind: 'rule' })}>
            <Plus /> Nueva regla
          </Button>
        }
      />

      {isPending ? (
        <Skeleton className="h-40 rounded-xl" />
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
          <Card data-tutorial="rules-list" className="max-w-3xl gap-0 divide-y py-0">
            {rules.map((rule, i) => (
              <RuleRow
                key={rule.id}
                rule={rule}
                position={i + 1}
                summary={describeRule(rule, lookups)}
                onUp={i > 0 ? () => move(i, -1) : undefined}
                onDown={i < rules.length - 1 ? () => move(i, 1) : undefined}
              />
            ))}
          </Card>
          <p className="mt-3 max-w-3xl text-xs text-muted-foreground">
            Se evalúan de arriba hacia abajo: si dos reglas asignan una categoría, gana la de más
            arriba. En lo que cargás a mano solo completan lo que dejaste vacío.
          </p>
        </>
      )}
    </>
  );
}

function RuleRow({
  rule,
  position,
  summary,
  onUp,
  onDown,
}: {
  rule: Rule;
  position: number;
  summary: { when: string; then: string };
  onUp?: () => void;
  onDown?: () => void;
}) {
  const openDialog = useOpenDialog();
  const [confirm, setConfirm] = useState<'delete' | 'apply' | null>(null);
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
    <div className={cn('flex items-center gap-3 px-5 py-3', !rule.enabled && 'opacity-60')}>
      <span className="w-5 text-center text-sm text-muted-foreground tabular-nums">{position}</span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className="truncate font-medium">{rule.name}</span>
        <span className="text-sm text-muted-foreground">
          {summary.when} → <span className="text-foreground">{summary.then}</span>
        </span>
      </div>
      <Switch
        checked={rule.enabled}
        onCheckedChange={(v) => toggle.mutate(v)}
        aria-label={rule.enabled ? `Desactivar ${rule.name}` : `Activar ${rule.name}`}
      />
      <div className="flex">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Subir prioridad"
          disabled={!onUp}
          onClick={onUp}
        >
          <ArrowUp />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label="Bajar prioridad"
          disabled={!onDown}
          onClick={onDown}
        >
          <ArrowDown />
        </Button>
      </div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Acciones de ${rule.name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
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
    </div>
  );
}
