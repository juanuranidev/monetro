import { z } from 'zod';
import { type Currency, currencySchema } from './catalogs.js';
import { amountSchema, positiveAmountSchema } from './money.js';

/**
 * Proyección de caja (herramienta): el saldo de hoy más lo que ya se sabe que va a entrar o salir
 * y los supuestos de la persona (sueldo, otros gastos, extras, renovación de plazos fijos).
 */

/** Qué tipo de ingreso extra se puede sumar, por ahora. */
export const CASH_EXTRA_LABELS = ['Salario', 'Bono', 'Aguinaldo'] as const;
export const CASH_PROJECTION_MONTHS = [3, 6, 12, 24] as const;
export const MAX_CASH_EXTRAS = 50;

/** Un ingreso extra de un mes puntual (aguinaldo, bono…). */
export const cashExtraSchema = z.object({
  /** AAAA-MM. */
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Elegí un mes válido'),
  amount: positiveAmountSchema,
  label: z.enum(CASH_EXTRA_LABELS),
});
export type CashExtra = z.infer<typeof cashExtraSchema>;

export const cashProjectionQuerySchema = z.object({
  currency: currencySchema,
  /** "false": solo cuenta lo que está en `currency`, sin convertir lo de la otra moneda. */
  convert: z.enum(['true', 'false']).default('true'),
  /** Cuántos meses mostrar, empezando por el actual. */
  months: z.coerce.number().int().min(1).max(24).default(6),
  /** Sueldo mensual en `currency`. Sin valor: el promedio de los sueldos del año. */
  salary: amountSchema.optional(),
  /** Gasto mensual que no es fijo (comida, salidas…), en `currency`. */
  otherExpenses: amountSchema.default('0'),
  /** Lista de `CashExtra` en JSON. */
  extras: z
    .string()
    .default('[]')
    .transform((raw, ctx) => {
      try {
        return z.array(cashExtraSchema).max(MAX_CASH_EXTRAS).parse(JSON.parse(raw));
      } catch {
        ctx.issues.push({ code: 'custom', message: 'Los ingresos extra no son válidos', input: raw });
        return z.NEVER;
      }
    }),
  /** Ids de gastos recurrentes que no se descuentan, separados por coma. */
  skipRecurring: z
    .string()
    .default('')
    .transform((raw) => raw.split(',').filter(Boolean)),
});
export type CashProjectionQuery = z.output<typeof cashProjectionQuerySchema>;

export type CashEventKind =
  | 'recurring'
  | 'card'
  | 'salary'
  | 'extra'
  | 'other';

export interface CashEvent {
  /** AAAA-MM-DD. */
  date: string;
  kind: CashEventKind;
  label: string;
  /** Con signo: positivo entra, negativo sale. */
  amount: string;
}

export interface CashProjectionDay {
  date: string;
  balance: string;
}

export interface CashProjectionMonth {
  /** AAAA-MM. */
  month: string;
  salary: string;
  extras: string;
  /** Gastos fijos (recurrentes), positivo. */
  fixed: string;
  /** Otros gastos del supuesto, positivo. */
  other: string;
  /** Resúmenes de tarjeta que vencen en el mes, positivo. */
  cards: string;
  /** Plata disponible al cierre del mes. */
  balance: string;
}

export interface CashProjection {
  currency: Currency;
  today: string;
  startBalance: string;
  /** Desde hoy hasta el fin del último mes, con el saldo disponible al cierre de cada día. */
  days: CashProjectionDay[];
  months: CashProjectionMonth[];
  events: CashEvent[];
  endOfMonth: CashProjectionDay;
  in30: CashProjectionDay;
  in60: CashProjectionDay;
  lowest: CashProjectionDay;
  /** Primer día con saldo disponible negativo, si hay. */
  firstNegative: string | null;
  /** Sueldo de los supuestos: promedio del año o el que escribió la persona. */
  salary: {
    used: string;
    average: string | null;
    /** Cuántos sueldos del año entraron en el promedio. */
    count: number;
    /** Día del mes en que suele cobrar. */
    day: number | null;
  };
  skipped: {
    /** Tarjetas sin día de cierre o de vencimiento: no se proyecta su resumen. */
    cardsWithoutDates: number;
    /** Movimientos en la otra moneda que quedaron afuera por no haber cotización. */
    noRate: number;
  };
}
