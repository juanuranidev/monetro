import { zodResolver } from '@hookform/resolvers/zod';
import {
  LABELS,
  OPERATORS_BY_FIELD,
  type Rule,
  RULE_ACTION_LABELS,
  RULE_ACTION_TYPES,
  RULE_FIELDS,
  RULE_LABELS,
  type RuleAction,
  ruleInputSchema,
  TRANSACTION_TYPES,
} from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { Plus, X } from '@/components/icons';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import type { z } from 'zod';
import { FormActions } from '@/components/form-dialog';
import { FormField } from '@/components/form-field';
import { SelectField } from '@/components/select-field';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { FormError } from '@/features/auth/auth-card';
import { api } from '@/lib/api';
import { accountsQuery, cardsQuery, categoriesQuery, useApiMutation } from '@/lib/queries';

type Values = z.input<typeof ruleInputSchema>;
type Output = z.output<typeof ruleInputSchema>;

const newAction = (type: RuleAction['type']): RuleAction =>
  type === 'set_category'
    ? { type, categoryId: '' }
    : type === 'set_description'
      ? { type, value: '' }
      : { type };

export function RuleForm({ rule, onDone }: { rule?: Rule; onDone: () => void }) {
  const { data: accounts = [] } = useQuery(accountsQuery);
  const { data: cards = [] } = useQuery(cardsQuery);
  const { data: categories = [] } = useQuery(categoriesQuery);
  const form = useForm<Values, unknown, Output>({
    resolver: zodResolver(ruleInputSchema),
    defaultValues: rule ?? {
      name: '',
      match: 'all',
      conditions: [{ field: 'description', operator: 'contains', value: '' }],
      actions: [{ type: 'set_category', categoryId: '' }],
    },
  });
  const conditions = useFieldArray({ control: form.control, name: 'conditions' });
  const actions = useFieldArray({ control: form.control, name: 'actions' });
  const watched = useWatch({ control: form.control, name: 'conditions' });
  const save = useApiMutation(
    (body: Output) =>
      rule
        ? api(`/rules/${rule.id}`, { method: 'PATCH', body })
        : api('/rules', { method: 'POST', body }),
    [['rules']],
    rule ? 'Regla actualizada' : 'Regla creada. Se aplica a los movimientos nuevos.',
  );
  const { errors } = form.formState;

  const valueOptions = (field: string) => {
    if (field === 'type')
      return TRANSACTION_TYPES.map((t) => ({ value: t, label: LABELS.transactionType[t] }));
    if (field === 'accountId')
      return accounts.map((a) => ({ value: a.id, label: `${a.emoji} ${a.name}` }));
    if (field === 'creditCardId') return cards.map((c) => ({ value: c.id, label: c.name }));
    return null;
  };

  return (
    <form
      className="grid gap-5"
      noValidate
      onSubmit={form.handleSubmit((v) => save.mutate(v, { onSuccess: onDone }))}
    >
      <FormField
        label="Nombre"
        placeholder="Viajes en Uber"
        error={errors.name?.message}
        {...form.register('name')}
      />

      <fieldset className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <legend className="text-sm font-medium">Cuando</legend>
          {conditions.fields.length > 1 && (
            <Controller
              control={form.control}
              name="match"
              render={({ field }) => (
                <ToggleGroup
                  type="single"
                  variant="outline"
                  size="sm"
                  value={field.value}
                  onValueChange={(v) => v && field.onChange(v)}
                  aria-label="Cómo combinar las condiciones"
                >
                  <ToggleGroupItem value="all">Se cumplen todas</ToggleGroupItem>
                  <ToggleGroupItem value="any">Se cumple alguna</ToggleGroupItem>
                </ToggleGroup>
              )}
            />
          )}
        </div>
        {conditions.fields.map((item, i) => {
          const field = watched?.[i]?.field ?? 'description';
          const options = valueOptions(field);
          const err = errors.conditions?.[i];
          return (
            <div
              key={item.id}
              className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:items-start"
            >
              <Controller
                control={form.control}
                name={`conditions.${i}.field`}
                render={({ field: f }) => (
                  <div className="[&_label]:sr-only">
                    <SelectField
                      label="Campo"
                      value={f.value}
                      onChange={(v) => {
                        f.onChange(v);
                        const op = OPERATORS_BY_FIELD[v as (typeof RULE_FIELDS)[number]][0]!;
                        form.setValue(`conditions.${i}.operator`, op);
                        form.setValue(`conditions.${i}.value`, '');
                      }}
                      options={RULE_FIELDS.map((x) => ({ value: x, label: RULE_LABELS.field[x] }))}
                    />
                  </div>
                )}
              />
              <Controller
                control={form.control}
                name={`conditions.${i}.operator`}
                render={({ field: f }) => (
                  <div className="[&_label]:sr-only">
                    <SelectField
                      label="Operador"
                      value={f.value}
                      onChange={f.onChange}
                      options={OPERATORS_BY_FIELD[field].map((op) => ({
                        value: op,
                        label: RULE_LABELS.operator[op],
                      }))}
                      error={err?.operator?.message}
                    />
                  </div>
                )}
              />
              {options ? (
                <Controller
                  control={form.control}
                  name={`conditions.${i}.value`}
                  render={({ field: f }) => (
                    <div className="[&_label]:sr-only">
                      <SelectField
                        label="Valor"
                        value={f.value || null}
                        onChange={(v) => f.onChange(v ?? '')}
                        placeholder="Elegí"
                        options={options}
                        error={err?.value?.message}
                      />
                    </div>
                  )}
                />
              ) : (
                <div className="grid gap-1">
                  <Input
                    aria-label="Valor"
                    placeholder={field === 'amount' ? '10000' : 'UBER'}
                    inputMode={field === 'amount' ? 'decimal' : undefined}
                    aria-invalid={!!err?.value}
                    {...form.register(`conditions.${i}.value`, {
                      setValueAs: (v: string) =>
                        field === 'amount' ? v.trim().replace(',', '.') : v,
                    })}
                  />
                  {err?.value && (
                    <p
                      role="alert"
                      className="text-sm leading-snug text-destructive [overflow-wrap:anywhere]"
                    >
                      {err.value.message}
                    </p>
                  )}
                </div>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Quitar condición"
                disabled={conditions.fields.length === 1}
                onClick={() => conditions.remove(i)}
              >
                <X />
              </Button>
            </div>
          );
        })}
        {conditions.fields.length < 10 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start"
            onClick={() =>
              conditions.append({ field: 'description', operator: 'contains', value: '' })
            }
          >
            <Plus /> Agregar condición
          </Button>
        )}
      </fieldset>

      <fieldset className="grid gap-3">
        <legend className="mb-3 text-sm font-medium">Entonces</legend>
        {actions.fields.map((item, i) => {
          const type = form.watch(`actions.${i}.type`);
          const err = errors.actions?.[i] as
            { categoryId?: { message?: string }; value?: { message?: string } } | undefined;
          return (
            <div
              key={item.id}
              className="grid gap-2 rounded-lg border bg-muted/30 p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] sm:items-start"
            >
              <div className="[&_label]:sr-only">
                <SelectField
                  label="Acción"
                  value={type}
                  onChange={(v) => actions.update(i, newAction(v as RuleAction['type']))}
                  options={RULE_ACTION_TYPES.map((t) => ({
                    value: t,
                    label: RULE_ACTION_LABELS[t],
                  }))}
                />
              </div>
              {type === 'set_category' && (
                <Controller
                  control={form.control}
                  name={`actions.${i}.categoryId` as const}
                  render={({ field: f }) => (
                    <div className="[&_label]:sr-only">
                      <SelectField
                        label="Categoría"
                        value={(f.value as string) || null}
                        onChange={(v) => f.onChange(v ?? '')}
                        placeholder="Elegí una categoría"
                        options={categories.map((c) => ({
                          value: c.id,
                          label: `${c.emoji} ${c.name}`,
                        }))}
                        error={err?.categoryId?.message}
                      />
                    </div>
                  )}
                />
              )}
              {type === 'set_description' && (
                <div className="grid gap-1">
                  <Input
                    aria-label="Nueva descripción"
                    placeholder="Uber"
                    aria-invalid={!!err?.value}
                    {...form.register(`actions.${i}.value` as const)}
                  />
                  {err?.value && (
                    <p
                      role="alert"
                      className="text-sm leading-snug text-destructive [overflow-wrap:anywhere]"
                    >
                      {err.value.message}
                    </p>
                  )}
                </div>
              )}
              {type === 'exclude_from_stats' && (
                <p className="self-center text-sm text-muted-foreground">
                  No cuenta en los totales.
                </p>
              )}
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Quitar acción"
                disabled={actions.fields.length === 1}
                onClick={() => actions.remove(i)}
              >
                <X />
              </Button>
            </div>
          );
        })}
        {actions.fields.length < 3 && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="justify-self-start"
            onClick={() => actions.append(newAction('set_category'))}
          >
            <Plus /> Agregar acción
          </Button>
        )}
      </fieldset>

      <FormError error={save.error} />
      <FormActions pending={save.isPending} submitLabel={rule ? 'Guardar' : 'Crear regla'} />
    </form>
  );
}
