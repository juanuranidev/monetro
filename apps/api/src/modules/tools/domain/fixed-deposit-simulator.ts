import {
  type Currency,
  daysBetweenDates,
  type FixedDepositSimulation,
  type SimulatedMonth,
  type SimulatedPeriod,
} from '@monetro/shared';
import { Decimal } from 'decimal.js';

const DAYS_PER_YEAR = 365;

export interface FixedDepositSimulationInput {
  currency: Currency;
  /** Decimal como string, por ejemplo "1000000". */
  principal: string;
  /** TNA en porcentaje, por ejemplo "37". */
  tna: string;
  termDays: number;
  termCount: number;
  /** Fecha de inicio YYYY-MM-DD. */
  startDate: string;
}

/** Interés simple sobre `days` días a TNA / 365. Sin redondear: el redondeo es solo para mostrar. */
const simpleInterest = (capital: Decimal, tna: Decimal, days: number) =>
  capital.times(tna).div(100).times(days).div(DAYS_PER_YEAR);

const shiftDate = (date: string, days: number) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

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

const money = (d: Decimal) => d.toFixed(2);

/**
 * Plazos fijos seguidos con reinversión: cada vencimiento suma capital + interés y el siguiente
 * plazo arranca con ese total. Se compara contra retirar los intereses en cada vencimiento.
 * Dentro de un plazo el interés se devenga día a día (igual que en la valuación de plazos fijos).
 */
export const simulateFixedDeposit = (
  input: FixedDepositSimulationInput,
): FixedDepositSimulation => {
  const principal = new Decimal(input.principal);
  const tna = new Decimal(input.tna);
  const { termDays: P, termCount: n, startDate } = input;

  // capitals[k] = capital al inicio del plazo k (capitals[n] = valor final).
  const capitals: Decimal[] = [principal];
  for (let k = 0; k < n; k++) {
    const current = capitals[k] as Decimal;
    capitals.push(current.plus(simpleInterest(current, tna, P)));
  }
  const interestPerTerm = simpleInterest(principal, tna, P);

  const totalDays = n * P;
  const endDate = shiftDate(startDate, totalDays);

  const periods: SimulatedPeriod[] = [];
  for (let k = 0; k < n; k++) {
    const startCapital = capitals[k] as Decimal;
    const endCapital = capitals[k + 1] as Decimal;
    periods.push({
      n: k + 1,
      startDate: shiftDate(startDate, k * P),
      endDate: shiftDate(startDate, (k + 1) * P),
      startCapital: money(startCapital),
      interest: money(endCapital.minus(startCapital)),
      endCapital: money(endCapital),
    });
  }

  // Valor en un día del período (0..totalDays).
  const withReinvestment = (day: number) => {
    const k = Math.min(Math.floor(day / P), n - 1);
    const capital = capitals[k] as Decimal;
    return capital.plus(simpleInterest(capital, tna, day - k * P));
  };
  const withoutReinvestment = (day: number) => {
    const k = Math.floor(day / P);
    return principal
      .plus(interestPerTerm.times(k))
      .plus(simpleInterest(principal, tna, day - k * P));
  };

  // Cortes mensuales desde el inicio, más el vencimiento final.
  const cutDates: string[] = [];
  for (let m = 0; ; m++) {
    const date = addMonths(startDate, m);
    if (date > endDate) break;
    cutDates.push(date);
    if (date === endDate) break;
  }
  if (cutDates[cutDates.length - 1] !== endDate) cutDates.push(endDate);

  const monthly: SimulatedMonth[] = cutDates.map((date) => {
    const days = daysBetweenDates(startDate, date);
    const value = withReinvestment(days);
    const plain = withoutReinvestment(days);
    return {
      date,
      days,
      value: money(value),
      interest: money(value.minus(principal)),
      valueWithoutReinvestment: money(plain),
      interestWithoutReinvestment: money(plain.minus(principal)),
    };
  });

  const finalValue = capitals[n] as Decimal;
  const noReinvestFinal = principal.plus(interestPerTerm.times(n));

  return {
    currency: input.currency,
    principal: money(principal),
    tna: input.tna,
    termDays: P,
    termCount: n,
    startDate,
    endDate,
    finalValue: money(finalValue),
    totalInterest: money(finalValue.minus(principal)),
    withoutReinvestment: {
      finalValue: money(noReinvestFinal),
      totalInterest: money(interestPerTerm.times(n)),
    },
    reinvestmentGain: money(finalValue.minus(noReinvestFinal)),
    periods,
    monthly,
  };
};
