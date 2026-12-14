import { z } from 'zod';
import { type Currency, currencySchema } from './catalogs.js';
import { positiveAmountSchema } from './money.js';

/**
 * Gastos fijos: plantilla de lo que se repite (alquiler, expensas, gimnasio). Cada vencimiento es una
 * ocurrencia que se paga registrando un movimiento o vinculando uno que ya existe.
 */

/** Cada cuántos meses toca. */
export const RECURRING_INTERVALS = [1, 2, 3, 6, 12] as const;
export type RecurringInterval = (typeof RECURRING_INTERVALS)[number];
export const RECURRING_INTERVAL_LABELS: Record<RecurringInterval, string> = {
  1: 'Todos los meses',
  2: 'Cada 2 meses',
  3: 'Cada 3 meses',
  6: 'Cada 6 meses',
  12: 'Una vez al año',
};

/** Mes "AAAA-MM". */
export const periodSchema = z
  .string()
  .regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Ingresá un mes válido, AAAA-MM');

/** Fecha "AAAA-MM-DD". */
export const dateSchema = z.iso.date({ error: 'Ingresá una fecha válida' });

const fields = {
  name: z.string().trim().min(1, 'Ingresá un nombre').max(80),
  /** Monto de cada vencimiento. */
  amount: positiveAmountSchema,
  /** Cuenta por defecto: de ella sale el pago y define la moneda. */
  accountId: z.uuid('Elegí una cuenta'),
  /** Si se paga con tarjeta (de esa cuenta). */
  creditCardId: z.uuid().nullable(),
  /** Solo con tarjeta: sus consumos pueden ser en ARS o USD. Sin tarjeta manda la cuenta. */
  currency: currencySchema.optional(),
  intervalMonths: z.coerce.number().pipe(z.literal(RECURRING_INTERVALS)),
  categoryId: z.uuid().nullable(),
  /** Día de vencimiento. Si el mes no llega (31 en febrero), vence el último día del mes. */
  dayOfMonth: z.coerce.number().int().min(1, 'Elegí un día del 1 al 31').max(31),
  startPeriod: periodSchema,
  /** Vigencia: último mes que se paga. Sin valor, sigue indefinidamente. */
  endPeriod: periodSchema.nullable(),
  /** Texto que suele aparecer en la descripción del movimiento (por ejemplo, el nombre del comercio). Sirve para sugerir pagos. */
  matchHint: z.string().trim().max(80).nullable(),
};

export const createRecurringExpenseSchema = z
  .object({
    ...fields,
    categoryId: fields.categoryId.default(null),
    creditCardId: fields.creditCardId.default(null),
    intervalMonths: fields.intervalMonths.default(1),
    /** Gasto que ya existe y del que sale este recurrente: queda como pago de su mes. */
    fromTransactionId: z.uuid().optional(),
    endPeriod: fields.endPeriod.default(null),
    matchHint: fields.matchHint.default(null),
  })
  .refine((d) => d.endPeriod === null || d.endPeriod >= d.startPeriod, {
    message: 'La vigencia tiene que terminar después de que empieza',
    path: ['endPeriod'],
  });
export type CreateRecurringExpenseInput = z.input<typeof createRecurringExpenseSchema>;

/**
 * Sin `.default()`: un PATCH no pisa lo que no se envía. `applyToFuture` decide si el cambio también
 * llega a los vencimientos de meses actuales y futuros que todavía no se pagaron. Los meses pasados
 * nunca cambian.
 */
export const updateRecurringExpenseSchema = z
  .object(fields)
  .partial()
  .extend({ applyToFuture: z.boolean().optional() });
export type UpdateRecurringExpenseInput = z.input<typeof updateRecurringExpenseSchema>;

export interface RecurringExpense {
  id: string;
  name: string;
  amount: string;
  currency: Currency;
  accountId: string;
  creditCardId: string | null;
  categoryId: string | null;
  intervalMonths: RecurringInterval;
  dayOfMonth: number;
  startPeriod: string;
  endPeriod: string | null;
  matchHint: string | null;
}

/** Gasto que se viene repitiendo y todavía no es recurrente: lo que propone la app. */
export interface RecurringCandidate {
  /** Último movimiento de la serie. */
  transactionId: string;
  name: string;
  amount: string;
  currency: Currency;
  accountId: string;
  creditCardId: string | null;
  categoryId: string | null;
  dayOfMonth: number;
  intervalMonths: RecurringInterval;
  matchHint: string;
  /** "AAAA-MM" del último. */
  startPeriod: string;
  /** Cuántos vencimientos seguidos se encontraron. */
  times: number;
}

/**
 * "pending": falta pagar y todavía no venció. "overdue": falta pagar y ya pasó el vencimiento.
 * "paid": hay un movimiento vinculado y vigente.
 */
export const RECURRING_OCCURRENCE_STATUSES = ['pending', 'overdue', 'paid'] as const;
export type RecurringOccurrenceStatus = (typeof RECURRING_OCCURRENCE_STATUSES)[number];

/** Lo que toca pagar en un mes: un gasto fijo con su fecha, su monto previsto y su estado. */
export interface RecurringOccurrence {
  id: string;
  recurringExpenseId: string;
  name: string;
  period: string;
  /** "AAAA-MM-DD". */
  dueDate: string;
  /** Monto previsto, congelado al generarse el mes. */
  amount: string;
  currency: Currency;
  status: RecurringOccurrenceStatus;
  /** Movimiento con el que se pagó. Null si no está pagado. */
  transactionId: string | null;
  /** El movimiento lo creó el pago (quitar el pago lo borra). Si se vinculó uno existente, no. */
  paymentCreatedTransaction: boolean;
  /** Monto del movimiento que pagó. Puede diferir del previsto (expensas que subieron). */
  paidAmount: string | null;
}

export const recurringOccurrencesQuerySchema = z.object({ period: periodSchema });
export type RecurringOccurrencesQuery = z.infer<typeof recurringOccurrencesQuerySchema>;

/**
 * Registrar el pago creando un movimiento. Sin monto, se usa el previsto; sin fecha, hoy.
 * La cuenta, la tarjeta y la categoría son las del gasto fijo.
 */
export const registerRecurringPaymentSchema = z.object({
  amount: positiveAmountSchema.optional(),
  occurredAt: dateSchema.optional(),
});
export type RegisterRecurringPaymentInput = z.input<typeof registerRecurringPaymentSchema>;

export const linkRecurringPaymentSchema = z.object({
  transactionId: z.uuid('Elegí un movimiento'),
});
export type LinkRecurringPaymentInput = z.input<typeof linkRecurringPaymentSchema>;

/** Movimiento que podría ser el pago de una ocurrencia. */
export interface RecurringPaymentSuggestion {
  transactionId: string;
  description: string;
  amount: string;
  currency: Currency;
  /** "AAAA-MM-DD" (día del movimiento en Buenos Aires). */
  occurredAt: string;
  /** Por qué se sugiere: monto parecido, texto parecido o ambos. */
  matchedBy: 'amount' | 'text' | 'both';
}

/**
 * Suscripciones que suelen aparecer en el resumen. La moneda la elige cada persona con la cuenta del
 * gasto, y el monto lo carga el usuario (cambia con los precios). `matchHint` ayuda a encontrar el
 * cobro entre los movimientos.
 */
export const KNOWN_SUBSCRIPTIONS = [
  { key: 'claude', name: 'Claude', matchHint: 'anthropic' },
  { key: 'chatgpt', name: 'ChatGPT', matchHint: 'openai' },
  { key: 'mercado-libre', name: 'Mercado Libre', matchHint: 'mercadolibre' },
  { key: 'netflix', name: 'Netflix', matchHint: 'netflix' },
  { key: 'spotify', name: 'Spotify', matchHint: 'spotify' },
  { key: 'youtube-premium', name: 'YouTube Premium', matchHint: 'youtube' },
  { key: 'disney-plus', name: 'Disney+', matchHint: 'disney' },
] as const satisfies readonly { key: string; name: string; matchHint: string }[];
export type KnownSubscription = (typeof KNOWN_SUBSCRIPTIONS)[number];

/** Un vencimiento que todavía no se pagó, para proyectar la caja. */
export interface RecurringUpcoming {
  /** Id del gasto recurrente. */
  id: string;
  name: string;
  /** AAAA-MM-DD. */
  dueDate: string;
  amount: string;
  currency: Currency;
  accountId: string;
  creditCardId: string | null;
}
