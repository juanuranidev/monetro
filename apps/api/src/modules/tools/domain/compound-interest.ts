import {
  type CompoundInterestSimulation,
  type Currency,
  type SimulatedDay,
  type SimulatedMonth,
  type SimulatedYear,
} from '@monetro/shared';
import { Decimal } from 'decimal.js';

export interface CompoundInterestInput {
  currency: Currency;
  /** Decimal como string, por ejemplo "1000000". */
  principal: string;
  /** TNA en porcentaje, por ejemplo "37". */
  tna: string;
  /** Veces por año que se capitaliza el interés. */
  timesPerYear: number;
  /** Plazo total en meses. */
  months: number;
  /** Fecha de inicio YYYY-MM-DD. */
  startDate: string;
}

/** Suma meses calendario. Si el día no existe en el mes destino (31 → feb), cae en el último día. */
export const addMonths = (date: string, months: number) => {
  const [y, m, day] = date.split('-').map(Number) as [number, number, number];
  const total = m - 1 + months;
  const year = y + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${year}-${pad(month + 1)}-${pad(Math.min(day, lastDay))}`;
};

const DAY_MS = 86_400_000;

const addDays = (date: string, days: number) =>
  new Date(Date.parse(date) + days * DAY_MS).toISOString().slice(0, 10);

const money = (d: Decimal) => d.toFixed(2);

/**
 * Interés compuesto con reinversión. La tasa de cada período es TNA / veces por año. El valor en
 * el mes `m` es el capital capitalizado en los períodos completos más el interés devengado del
 * período en curso (lineal dentro del período, como en la valuación de plazos fijos).
 * Sin reinversión, el interés se retira en cada tramo y el capital queda igual.
 */
export const simulateCompoundInterest = (
  input: CompoundInterestInput,
): CompoundInterestSimulation => {
  const principal = new Decimal(input.principal);
  const tna = new Decimal(input.tna).div(100);
  const n = input.timesPerYear;
  const M = input.months;
  const { startDate } = input;
  const periodRate = tna.div(n);

  // Valor con reinversión a los `months` meses desde el inicio.
  const valueAt = (months: number) => {
    const periods = new Decimal(months).times(n).div(12);
    const k = periods.floor();
    const fraction = periods.minus(k);
    const compounded = principal.times(new Decimal(1).plus(periodRate).pow(k.toNumber()));
    return compounded.times(new Decimal(1).plus(periodRate.times(fraction)));
  };
  // Valor sin reinversión: el interés se retira y el capital queda igual, devengado lineal.
  const withoutAt = (months: number) => principal.plus(principal.times(tna).times(months).div(12));

  const years: SimulatedYear[] = [];
  const totalYears = Math.ceil(M / 12);
  for (let y = 0; y < totalYears; y++) {
    const startM = y * 12;
    const endM = Math.min((y + 1) * 12, M);
    const startCapital = valueAt(startM);
    const endCapital = valueAt(endM);
    years.push({
      n: y + 1,
      startDate: addMonths(startDate, startM),
      endDate: addMonths(startDate, endM),
      startCapital: money(startCapital),
      interest: money(endCapital.minus(startCapital)),
      endCapital: money(endCapital),
    });
  }

  const monthly: SimulatedMonth[] = [];
  let previous = principal;
  for (let m = 0; m <= M; m++) {
    const value = valueAt(m);
    const plain = withoutAt(m);
    monthly.push({
      date: addMonths(startDate, m),
      months: m,
      value: money(value),
      monthInterest: money(value.minus(previous)),
      interest: money(value.minus(principal)),
      valueWithoutReinvestment: money(plain),
      interestWithoutReinvestment: money(plain.minus(principal)),
    });
    previous = value;
  }

  // Un plazo de un mes o menos también se muestra por día. La fracción de mes se mide contra el total
  // de días, así el último día coincide con el valor final.
  const daily: SimulatedDay[] = [];
  if (M <= 1) {
    const totalDays = (Date.parse(addMonths(startDate, M)) - Date.parse(startDate)) / DAY_MS;
    let previousValue = principal;
    for (let d = 0; d <= totalDays; d++) {
      const value = valueAt((d / totalDays) * M);
      daily.push({
        date: addDays(startDate, d),
        days: d,
        value: money(value),
        dayInterest: money(value.minus(previousValue)),
        interest: money(value.minus(principal)),
      });
      previousValue = value;
    }
  }

  const finalValue = valueAt(M);
  const noReinvestFinal = withoutAt(M);
  const effectiveRate = new Decimal(1).plus(periodRate).pow(n).minus(1).times(100);

  return {
    currency: input.currency,
    principal: money(principal),
    tna: input.tna,
    timesPerYear: n,
    months: M,
    startDate,
    endDate: addMonths(startDate, M),
    effectiveAnnualRate: effectiveRate.toFixed(2),
    finalValue: money(finalValue),
    totalInterest: money(finalValue.minus(principal)),
    withoutReinvestment: {
      finalValue: money(noReinvestFinal),
      totalInterest: money(noReinvestFinal.minus(principal)),
    },
    reinvestmentGain: money(finalValue.minus(noReinvestFinal)),
    years,
    monthly,
    daily,
  };
};
