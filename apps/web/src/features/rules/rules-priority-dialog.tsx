import {
  type Account,
  type CreditCard,
  evaluateRules,
  LABELS,
  type Rule,
  type RuleAction,
  RULE_ACTION_LABELS,
  type RuleSubject,
  ruleMatches,
  type TransactionType,
} from '@monetro/shared';
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { GripVertical } from '@/components/icons';
import { useState } from 'react';
import { SelectField } from '@/components/select-field';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { api } from '@/lib/api';
import {
  accountsQuery,
  cardsQuery,
  categoriesQuery,
  rulesQuery,
  useApiMutation,
} from '@/lib/queries';
import { cn } from '@/lib/utils';

interface Sample {
  description: string;
  amount: string;
  type: TransactionType;
  accountId: string;
  creditCardId: string;
}

const EMPTY_SAMPLE: Sample = {
  description: '',
  amount: '',
  type: 'expense',
  accountId: '',
  creditCardId: '',
};

/** Dónde cae el movimiento de ejemplo en cada regla, en el orden actual. */
function analyze(rules: Rule[], subject: RuleSubject) {
  const winners = new Map<RuleAction['type'], Rule>();
  return rules.map((rule) => {
    if (!rule.enabled) return { rule, status: 'off' as const, notes: [] as string[] };
    if (!ruleMatches(rule, subject))
      return { rule, status: 'miss' as const, notes: [] as string[] };
    const notes = rule.actions.map((action) => {
      const winner = winners.get(action.type);
      if (winner) return `${RULE_ACTION_LABELS[action.type]}: la pisa «${winner.name}»`;
      winners.set(action.type, rule);
      return `${RULE_ACTION_LABELS[action.type]}: la aplica`;
    });
    return { rule, status: 'hit' as const, notes };
  });
}

const STATUS_TEXT = {
  hit: { label: 'Coincide', className: 'text-primary' },
  miss: { label: 'No coincide', className: 'text-muted-foreground' },
  off: { label: 'Apagada, no se evalúa', className: 'text-muted-foreground' },
} as const;

export function RulePriorityDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const { data: rules = [] } = useQuery(rulesQuery);
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const [sample, setSample] = useState<Sample>(EMPTY_SAMPLE);

  const reorder = useApiMutation(
    (ids: string[]) => api<Rule[]>('/rules/order', { method: 'PUT', body: { ids } }),
    [['rules']],
  );

  // Pointer para mouse y táctil; teclado para quien no usa el mouse.
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const from = rules.findIndex((r) => r.id === active.id);
    const to = rules.findIndex((r) => r.id === over.id);
    if (from < 0 || to < 0) return;
    const ordered = arrayMove(rules, from, to);
    // Se muestra el orden nuevo al instante; si falla, la próxima lectura lo corrige.
    queryClient.setQueryData(rulesQuery.queryKey, ordered);
    reorder.mutate(ordered.map((r) => r.id));
  };

  const accountId = sample.accountId || accounts[0]?.id || '';
  const amount = /^\d+(\.\d{1,4})?$/.test(sample.amount) ? sample.amount : '0';
  const subject: RuleSubject = {
    description: sample.description,
    amount,
    type: sample.type,
    accountId,
    creditCardId: sample.creditCardId || null,
  };
  const rows = analyze(rules, subject);
  const effects = evaluateRules(rules, subject);
  const categoryName = categories.find((c) => c.id === effects.categoryId);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Prioridad de las reglas</DialogTitle>
          <DialogDescription>
            Las reglas se aplican de arriba hacia abajo. Si dos reglas hacen lo mismo (por ejemplo,
            asignar la categoría), gana la que está más arriba. Arrastrá una regla para cambiarla de
            lugar.
          </DialogDescription>
        </DialogHeader>

        <section className="grid gap-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2 grid gap-2">
              <Label htmlFor="sample-description">Descripción</Label>
              <Input
                id="sample-description"
                placeholder="Ej: UBER *TRIP"
                value={sample.description}
                onChange={(e) => setSample({ ...sample, description: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="sample-amount">Monto</Label>
              <Input
                id="sample-amount"
                inputMode="decimal"
                placeholder="0"
                value={sample.amount}
                onChange={(e) => setSample({ ...sample, amount: e.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label>Tipo</Label>
              <ToggleGroup
                type="single"
                variant="outline"
                className="grid w-full grid-cols-2"
                value={sample.type}
                onValueChange={(v) => v && setSample({ ...sample, type: v as TransactionType })}
              >
                {/* Gasto en rosa (lo que sale) e ingreso en esmeralda (lo que entra): el seleccionado se ve. */}
                <ToggleGroupItem
                  value="expense"
                  className="w-full data-[state=on]:border-negative/40 data-[state=on]:bg-negative/15 data-[state=on]:text-negative"
                >
                  {LABELS.transactionType.expense}
                </ToggleGroupItem>
                <ToggleGroupItem
                  value="income"
                  className="w-full data-[state=on]:border-positive/40 data-[state=on]:bg-positive/15 data-[state=on]:text-positive"
                >
                  {LABELS.transactionType.income}
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <SelectField
              label="Cuenta"
              value={accountId}
              onChange={(v) => setSample({ ...sample, accountId: v ?? '' })}
              options={accounts.map((a: Account) => ({
                value: a.id,
                label: `${a.emoji} ${a.name}`,
              }))}
              placeholder="Elegí una cuenta"
            />
            <SelectField
              label="Tarjeta"
              value={sample.creditCardId}
              onChange={(v) => setSample({ ...sample, creditCardId: v ?? '' })}
              options={cards.map((c: CreditCard) => ({ value: c.id, label: c.name }))}
              emptyLabel="Sin tarjeta"
            />
          </div>

          <div className="grid gap-1 rounded-lg bg-muted/40 p-3 text-sm">
            <span>
              <span className="text-muted-foreground">Categoría: </span>
              {categoryName ? `${categoryName.emoji} ${categoryName.name}` : 'sin cambios'}
            </span>
            <span>
              <span className="text-muted-foreground">Descripción: </span>
              {effects.description ?? 'sin cambios'}
            </span>
            <span>
              <span className="text-muted-foreground">Estadísticas: </span>
              {effects.excludeFromStats ? 'se excluye' : 'se incluye'}
            </span>
          </div>
        </section>

        <section className="grid gap-2">
          <h3 className="text-sm font-medium">Orden de aplicación</h3>
          {rows.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay reglas para ordenar.</p>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
              <SortableContext
                items={rules.map((r) => r.id)}
                strategy={verticalListSortingStrategy}
              >
                <ol className="grid gap-2">
                  {rows.map((row, i) => (
                    <SortableRule key={row.rule.id} position={i + 1} {...row} />
                  ))}
                </ol>
              </SortableContext>
            </DndContext>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}

function SortableRule({
  rule,
  position,
  status,
  notes,
}: {
  rule: Rule;
  position: number;
  status: 'hit' | 'miss' | 'off';
  notes: string[];
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: rule.id });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        'flex items-center gap-3 rounded-lg border bg-card p-3',
        isDragging && 'relative z-10 shadow-lg',
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        aria-label={`Arrastrar ${rule.name} para cambiar su prioridad`}
        className="grid size-8 shrink-0 cursor-grab touch-none place-items-center rounded-md text-muted-foreground hover:bg-muted active:cursor-grabbing"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="w-5 text-center text-sm text-muted-foreground tabular-nums">{position}</span>
      <div className="grid min-w-0 flex-1 gap-0.5">
        <span className={cn('truncate font-medium', status === 'off' && 'opacity-60')}>
          {rule.name}
        </span>
        <span className={cn('text-xs', STATUS_TEXT[status].className)}>
          {STATUS_TEXT[status].label}
          {notes.length > 0 && ` · ${notes.join(' · ')}`}
        </span>
      </div>
    </li>
  );
}
