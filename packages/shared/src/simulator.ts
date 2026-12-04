import { z } from 'zod';
import { currencySchema, type Currency } from './catalogs.js';
import { positiveAmountSchema } from './money.js';
import { tnaSchema } from './fixed-deposits.js';

/**
 * Calculadora de interés compuesto: el interés se capitaliza `timesPerYear` veces por año (12 =
 * mensual, 365 = diario) y se reinvierte en cada período. Se calcula en la API; nada se guarda.
 */

const dateSchema = z.iso.date({ error: 'Ingresá una fecha válida' });

export const MAX_TIMES_PER_YEAR = 365;
export const MAX_MONTHS = 600;

export const simulateCompoundInterestSchema = z.object({
  currency: currencySchema,
  principal: positiveAmountSchema,
  tna: tnaSchema,
  /** Cuántas veces por año se capitaliza: 1 anual, 4 trimestral, 12 mensual, 365 diaria. */
  timesPerYear: z
    .number({ error: 'Ingresá cuántas veces por año' })
    .int('Tiene que ser un número entero')
    .min(1, 'Tiene que ser al menos 1 vez por año')
    .max(MAX_TIMES_PER_YEAR, `No puede pasar de ${MAX_TIMES_PER_YEAR} veces por año`),
  /** Plazo total en meses. */
  months: z
    .number({ error: 'Ingresá el plazo en meses' })
    .int('El plazo tiene que ser un número entero de meses')
    .min(1, 'El plazo tiene que ser de al menos 1 mes')
    .max(MAX_MONTHS, `El plazo no puede pasar de ${MAX_MONTHS} meses`),
  startDate: dateSchema,
});
export type SimulateCompoundInterestInput = z.input<typeof simulateCompoundInterestSchema>;

/** Un año (o el último tramo, si el plazo no es múltiplo de 12 meses). */
export interface SimulatedYear {
  n: number;
  startDate: string;
  endDate: string;
  startCapital: string;
  interest: string;
  endCapital: string;
}

export interface SimulatedMonth {
  /** Fecha del corte mensual, y el vencimiento final. */
  date: string;
  /** Meses transcurridos desde el inicio. */
  months: number;
  /** Capital + interés, con reinversión. */
  value: string;
  /** Interés generado en este mes, con reinversión. */
  monthInterest: string;
  /** Interés acumulado desde el inicio, con reinversión. */
  interest: string;
  /** Capital + interés retirado hasta la fecha, sin reinversión. */
  valueWithoutReinvestment: string;
  interestWithoutReinvestment: string;
}

/** Un día del plazo, solo para plazos de un mes o menos. */
export interface SimulatedDay {
  date: string;
  /** Días transcurridos desde el inicio. */
  days: number;
  /** Capital + interés, con reinversión. */
  value: string;
  /** Interés generado en este día, con reinversión. */
  dayInterest: string;
  /** Interés acumulado desde el inicio, con reinversión. */
  interest: string;
}

export interface CompoundInterestSimulation {
  currency: Currency;
  principal: string;
  tna: string;
  timesPerYear: number;
  months: number;
  startDate: string;
  endDate: string;
  /** Tasa efectiva anual: lo que rinde en un año con esa frecuencia de reinversión, en %. */
  effectiveAnnualRate: string;
  /** Valor final con reinversión. */
  finalValue: string;
  /** Intereses ganados con reinversión. */
  totalInterest: string;
  withoutReinvestment: {
    finalValue: string;
    totalInterest: string;
  };
  /** Lo que se gana de más por reinvertir. */
  reinvestmentGain: string;
  years: SimulatedYear[];
  monthly: SimulatedMonth[];
  /** Detalle diario: solo si el plazo es de un mes o menos (si no, vacío). */
  daily: SimulatedDay[];
}
