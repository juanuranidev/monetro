import { z } from 'zod';
import { type Currency, currencySchema } from './catalogs.js';
import { cbuSchema } from './accounts.js';
import { commaToPoint, positiveAmountSchema } from './money.js';
import { type TransactionType, transactionTypeSchema } from './transaction-type.js';
import type { RuleAction, RuleCondition } from './rules.js';

export const TRANSACTION_STATUSES = ['confirmed', 'pending_review'] as const;
export const transactionStatusSchema = z.enum(TRANSACTION_STATUSES);
export type TransactionStatus = z.infer<typeof transactionStatusSchema>;

/** `adjustment`: lo creó "Nivelar" para igualar la cuenta con el saldo real del banco. `statement`: lo creó o corrigió la carga de un resumen de tarjeta. */
export const TRANSACTION_SOURCES = [
  'manual',
  'email',
  'adjustment',
  'statement',
  'mercadopago',
] as const;
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

const transactionFields = {
  type: transactionTypeSchema,
  /** Siempre positivo: el tipo dice si suma o resta. */
  amount: positiveAmountSchema,
  /** Sin tarjeta, tiene que ser la moneda de la cuenta. */
  currency: currencySchema,
  description: z.string().trim().min(1, 'Ingresá una descripción').max(200),
  occurredAt: z.iso.datetime({ offset: true, error: 'Ingresá una fecha válida' }),
  accountId: z.uuid('Elegí una cuenta'),
  creditCardId: z.uuid().nullable(),
  categoryId: z.uuid().nullable(),
  excludeFromStats: z.boolean(),
};

export const createTransactionSchema = z.object({
  ...transactionFields,
  creditCardId: transactionFields.creditCardId.default(null),
  categoryId: transactionFields.categoryId.default(null),
  // Sin valor = el usuario no eligió: las reglas pueden completarlo. Con valor, manda el usuario.
  excludeFromStats: transactionFields.excludeFromStats.optional(),
  /** Si sale a un CBU de una cuenta propia (misma moneda), es una transferencia entre cuentas. */
  destinationCbu: cbuSchema.nullable().default(null),
});
export type CreateTransactionInput = z.input<typeof createTransactionSchema>;

export const updateTransactionSchema = z
  .object({ ...transactionFields, status: transactionStatusSchema })
  .partial();
export type UpdateTransactionInput = z.input<typeof updateTransactionSchema>;

/** Confirmar varios pendientes a la vez. Los que ya no están pendientes se saltean. */
export const confirmPendingSchema = z.object({ ids: z.array(z.uuid()).min(1).max(100) });
export type ConfirmPendingInput = z.input<typeof confirmPendingSchema>;

/** Asignar (o quitar, con null) la categoría a varios movimientos a la vez. */
export const setCategorySchema = z.object({
  ids: z.array(z.uuid()).min(1).max(100),
  categoryId: z.uuid().nullable(),
});
export type SetCategoryInput = z.input<typeof setCategorySchema>;

/** Contar (false) o excluir (true) de estadísticas a varios movimientos a la vez. */
export const setStatsSchema = z.object({
  ids: z.array(z.uuid()).min(1).max(100),
  excludeFromStats: z.boolean(),
});
export type SetStatsInput = z.input<typeof setStatsSchema>;

/** Nivelar: el saldo real que informa el banco, puede ser negativo (descubierto). La diferencia la calcula la API, no el cliente. */
export const adjustBalanceSchema = z.object({
  bankBalance: z
    .string()
    .trim()
    .transform(commaToPoint)
    .pipe(
      z
        .string()
        .regex(/^-?\d{1,16}(\.\d{1,4})?$/, 'Ingresá un saldo válido, con hasta 4 decimales'),
    ),
  currency: currencySchema,
});
export type AdjustBalanceInput = z.input<typeof adjustBalanceSchema>;

export interface AdjustBalanceResult {
  /** Saldo del banco menos saldo de Monetro, con signo. "0.0000": no se creó nada. */
  difference: string;
  transaction: Transaction | null;
}

/** Tamaños de página que ofrece el listado. */
export const TRANSACTION_PAGE_SIZES = [10, 25, 50, 100] as const;

export const listTransactionsQuerySchema = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  accountId: z.uuid().optional(),
  status: transactionStatusSchema.optional(),
  type: transactionTypeSchema.optional(),
  /** Texto contenido en la descripción o, si es un número, comienzo del monto. */
  q: z.string().trim().max(200).optional(),
  /** Solo los movimientos de esta tarjeta. */
  creditCardId: z.uuid().optional(),
  /** `none`: sin tarjeta (lo que mueve el saldo de la cuenta). `some`: con tarjeta. */
  card: z.enum(['none', 'some']).optional(),
  /**
   * `counted`: los que cuentan en estadísticas. `excluded`: los que no (el movimiento o su cuenta
   * están excluidos). Sin valor: todos.
   */
  stats: z.enum(['counted', 'excluded']).optional(),
  /** Una categoría, o `none`: los que no tienen. */
  categoryId: z.union([z.uuid(), z.literal('none')]).optional(),
  /** `only`: patas de transferencias entre cuentas propias. `none`: todo lo demás. */
  transfer: z.enum(['only', 'none']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
});
export type ListTransactionsQuery = z.output<typeof listTransactionsQuerySchema>;

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: string;
  currency: Currency;
  description: string;
  occurredAt: string;
  accountId: string;
  creditCardId: string | null;
  categoryId: string | null;
  status: TransactionStatus;
  source: TransactionSource;
  excludeFromStats: boolean;
  /** Id compartido por las dos patas de una transferencia entre cuentas propias. */
  transferLinkId: string | null;
}

export interface TransactionTotals {
  currency: Currency;
  income: string;
  expense: string;
}

/** Movimiento listado. `balanceAfter`: saldo de la cuenta después de este movimiento (solo listados de una cuenta). */
export interface TransactionListItem extends Transaction {
  balanceAfter: string | null;
  /** La cuenta del movimiento está excluida de estadísticas: no suma en totales ni en el neto del día. */
  accountExcludedFromStats: boolean;
  /** Dólar oficial (venta) del día del movimiento. Null si no hay cotización guardada. */
  usdRate: string | null;
  /** Día del dato de `usdRate`. Distinto de la fecha del movimiento si se usó el último publicado antes. */
  usdRateDate: string | null;
  /** Monto del movimiento en USD al dólar de ese día. Null si no hay cotización. */
  usdAmount: string | null;
}

/** Ingresos y gastos en USD de todo el filtro (cada movimiento al dólar de su día). */
export interface TransactionTotalsUsd {
  income: string;
  expense: string;
}

export interface TransactionPage {
  items: TransactionListItem[];
  /** Cantidad de movimientos que cumplen el filtro, sin paginar. */
  total: number;
  /**
   * Ingresos y gastos por moneda de todo el filtro. Suman los confirmados que cuentan para
   * estadísticas; si el filtro pide otro `status`, o `stats=excluded`, suman esos.
   */
  totals: TransactionTotals[];
  /** Cuántos movimientos entran en `totals`. */
  summed: number;
  /** Mismos totales en USD. Null si falta alguna cotización del período. */
  totalsUsd: TransactionTotalsUsd | null;
}

/** Regla que se aplicó al movimiento, tal como quedó guardada al aplicarla. */
export interface AppliedRule {
  ruleId: string;
  /** Nombre al momento de aplicarla: se muestra aunque la regla ya no exista. */
  name: string;
  /** Qué aportó: categoría, exclusión y/o descripción. */
  kinds: RuleAction['type'][];
  /** Definición al momento de aplicarla, para saber si cambió después. */
  definition: { match: 'all' | 'any'; conditions: RuleCondition[]; actions: RuleAction[] };
}

/** Regla aplicada, con su estado hoy. */
export interface TransactionAppliedRule {
  ruleId: string;
  name: string;
  kinds: RuleAction['type'][];
  /** Activa: sigue existiendo y habilitada. Desactivada: existe pero está apagada. Eliminada: ya no existe. */
  status: 'active' | 'disabled' | 'deleted';
  /** La regla cambió (condiciones, acciones o nombre) desde que se aplicó. */
  changedSince: boolean;
}

/** Detalle de un movimiento: su valor en USD de ese día y las reglas que coinciden. */
export interface TransactionDetails {
  transaction: Transaction;
  usd: {
    casa: 'oficial';
    /** Venta del dólar oficial del día (o del último publicado antes). */
    rate: string | null;
    /** Día del dato de `rate`. */
    rateDate: string | null;
    amount: string | null;
  };
  /** Reglas que se aplicaron al movimiento. Vacío si fue anterior a guardar esta información. */
  appliedRules: TransactionAppliedRule[];
  /** La otra pata del vínculo de transferencia, si el movimiento está vinculado. */
  linkedLeg: Transaction | null;
}

/** Un par ingreso/gasto que parece una transferencia entre cuentas propias y todavía no está vinculado. */
export interface TransferSuggestion {
  income: Transaction;
  expense: Transaction;
  /** Alguna de las dos patas entra también en otro par: hay que elegir cuál es el correcto. */
  ambiguous: boolean;
}

export const dismissTransferSuggestionSchema = z.object({
  incomeId: z.uuid(),
  expenseId: z.uuid(),
});
export type DismissTransferSuggestionInput = z.infer<typeof dismissTransferSuggestionSchema>;
