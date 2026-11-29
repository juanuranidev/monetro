import { z } from 'zod';

export const RULE_FIELDS = ['description', 'amount', 'type', 'accountId', 'creditCardId'] as const;
export type RuleField = (typeof RULE_FIELDS)[number];

export const RULE_OPERATORS = ['contains', 'starts_with', 'equals', 'gt', 'lt'] as const;
export type RuleOperator = (typeof RULE_OPERATORS)[number];

/** Qué operadores admite cada campo. */
export const OPERATORS_BY_FIELD: Record<RuleField, readonly RuleOperator[]> = {
  description: ['contains', 'starts_with', 'equals'],
  amount: ['gt', 'lt', 'equals'],
  type: ['equals'],
  accountId: ['equals'],
  creditCardId: ['equals'],
};

export const RULE_LABELS = {
  field: {
    description: 'La descripción',
    amount: 'El monto',
    type: 'El tipo',
    accountId: 'La cuenta',
    creditCardId: 'La tarjeta',
  },
  operator: {
    contains: 'contiene',
    starts_with: 'empieza con',
    equals: 'es',
    gt: 'es mayor a',
    lt: 'es menor a',
  },
} as const;

export const ruleConditionSchema = z
  .object({
    field: z.enum(RULE_FIELDS),
    operator: z.enum(RULE_OPERATORS),
    value: z.string().trim().min(1, 'Completá el valor').max(200),
  })
  .refine((c) => OPERATORS_BY_FIELD[c.field].includes(c.operator), {
    message: 'Ese operador no aplica a ese campo',
    path: ['operator'],
  })
  .refine((c) => c.field !== 'amount' || /^\d{1,16}(\.\d{1,4})?$/.test(c.value), {
    message: 'Ingresá un monto válido',
    path: ['value'],
  });
export type RuleCondition = z.infer<typeof ruleConditionSchema>;

export const ruleActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('set_category'), categoryId: z.uuid('Elegí una categoría') }),
  z.object({ type: z.literal('exclude_from_stats') }),
  z.object({
    type: z.literal('set_description'),
    value: z.string().trim().min(1, 'Escribí la descripción').max(200),
  }),
]);
export type RuleAction = z.infer<typeof ruleActionSchema>;
export const RULE_ACTION_TYPES = ['set_category', 'exclude_from_stats', 'set_description'] as const;
export const RULE_ACTION_LABELS: Record<RuleAction['type'], string> = {
  set_category: 'Asignar la categoría',
  exclude_from_stats: 'Excluir de las estadísticas',
  set_description: 'Cambiar la descripción a',
};

const ruleFields = {
  name: z.string().trim().min(1, 'Ingresá un nombre').max(80),
  enabled: z.boolean(),
  match: z.enum(['all', 'any']),
  conditions: z.array(ruleConditionSchema).min(1, 'Agregá al menos una condición').max(10),
  actions: z.array(ruleActionSchema).min(1, 'Agregá al menos una acción').max(5),
};

export const ruleInputSchema = z.object({
  ...ruleFields,
  enabled: ruleFields.enabled.default(true),
  match: ruleFields.match.default('all'),
});
export type RuleInput = z.input<typeof ruleInputSchema>;

export const updateRuleSchema = z.object(ruleFields).partial();
export type UpdateRuleInput = z.input<typeof updateRuleSchema>;

/** Orden nuevo de todas las reglas: la primera tiene prioridad. */
export const reorderRulesSchema = z.object({ ids: z.array(z.uuid()).max(500) });

export interface Rule {
  id: string;
  name: string;
  priority: number;
  enabled: boolean;
  match: 'all' | 'any';
  conditions: RuleCondition[];
  actions: RuleAction[];
}
