import { daysBetweenDates, type FixedDepositStatus } from '@monetro/shared';
import { Decimal } from 'decimal.js';

const DAYS_PER_YEAR = 365;

/** Interés simple a TNA, sobre días corridos / 365, hasta el vencimiento. */
export const interestAt = (input: {
  principal: string;
  tna: string;
  startDate: string;
  maturityDate: string;
  asOf: string;
}): Decimal => {
  const term = daysBetweenDates(input.startDate, input.maturityDate);
  const elapsed = Math.min(Math.max(daysBetweenDates(input.startDate, input.asOf), 0), term);
  return new Decimal(input.principal)
    .times(input.tna)
    .div(100)
    .times(elapsed)
    .div(DAYS_PER_YEAR)
    .toDecimalPlaces(4);
};

/**
 * Valor de un plazo sin cobrar a `asOf`: capital más el interés devengado hasta ahí, o solo el capital
 * si la persona no quiere contar lo que todavía no cobró.
 */
export const valueAt = (
  input: Parameters<typeof interestAt>[0],
  includeAccruedInterest: boolean,
): Decimal =>
  includeAccruedInterest ? interestAt(input).plus(input.principal) : new Decimal(input.principal);

export const statusAt = (input: {
  maturityDate: string;
  settledAt: string | null;
  asOf: string;
}): FixedDepositStatus => {
  if (input.settledAt) return 'cobrado';
  return input.maturityDate <= input.asOf ? 'vencido' : 'vigente';
};
