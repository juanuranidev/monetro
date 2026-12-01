import { z } from 'zod';
import { currencySchema, type Currency } from './catalogs.js';
import { positiveAmountSchema } from './money.js';
import { tnaSchema } from './fixed-deposits.js';

/**
 * Simulador de plazo fijo: interés simple a TNA sobre días / 365, con reinversión de capital +
 * interés en cada vencimiento. Se calcula en la API; nada se guarda.
 */

const dateSchema = z.iso.date({ error: 'Ingresá una fecha válida' });

export const MAX_TERM_DAYS = 365;
export const MAX_TERM_COUNT = 120;

export const simulateFixedDepositSchema = z.object({
  currency: currencySchema,
  principal: positiveAmountSchema,
  tna: tnaSchema,
  /** Días de cada plazo fijo. */
  termDays: z
    .number({ error: 'Ingresá los días del plazo' })
    .int('Los días tienen que ser un número entero')
    .min(1, 'El plazo tiene que ser de al menos 1 día')
    .max(MAX_TERM_DAYS, `El plazo no puede pasar de ${MAX_TERM_DAYS} días`),
  /** Cuántos plazos seguidos se simulan, reinvirtiendo en cada vencimiento. */
  termCount: z
    .number({ error: 'Ingresá la cantidad de plazos' })
    .int('La cantidad tiene que ser un número entero')
    .min(1, 'Tiene que haber al menos 1 plazo')
    .max(MAX_TERM_COUNT, `No se pueden simular más de ${MAX_TERM_COUNT} plazos`),
  startDate: dateSchema,
});
export type SimulateFixedDepositInput = z.input<typeof simulateFixedDepositSchema>;

export interface SimulatedPeriod {
  n: number;
  startDate: string;
  endDate: string;
  startCapital: string;
  interest: string;
  endCapital: string;
}

export interface SimulatedMonth {
  /** Fecha del corte (mensual, y el vencimiento final). */
  date: string;
  /** Días transcurridos desde el inicio. */
  days: number;
  /** Capital + intereses devengados, con reinversión. */
  value: string;
  /** Intereses devengados o cobrados, con reinversión. */
  interest: string;
  /** Capital + intereses cobrados hasta la fecha, sin reinversión. */
  valueWithoutReinvestment: string;
  interestWithoutReinvestment: string;
}

export interface FixedDepositSimulation {
  currency: Currency;
  principal: string;
  tna: string;
  termDays: number;
  termCount: number;
  startDate: string;
  endDate: string;
  /** Valor final con reinversión en cada vencimiento. */
  finalValue: string;
  /** Intereses ganados con reinversión. */
  totalInterest: string;
  withoutReinvestment: {
    finalValue: string;
    totalInterest: string;
  };
  /** Lo que se gana de más por reinvertir. */
  reinvestmentGain: string;
  periods: SimulatedPeriod[];
  monthly: SimulatedMonth[];
}
