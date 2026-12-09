import type { Currency, RecurringPaymentSuggestion } from '@monetro/shared';
import { Decimal } from 'decimal.js';

/** Un movimiento que puede ser el pago: solo lo que hace falta para compararlo. */
export interface PaymentCandidate {
  transactionId: string;
  description: string;
  amount: string;
  currency: Currency;
  occurredAt: string;
}

/** Diferencia máxima entre lo previsto y lo pagado para considerar que coinciden los montos. */
export const AMOUNT_TOLERANCE = new Decimal('0.1');

/** Minúsculas y sin tildes, como el motor de reglas. */
export const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const amountMatches = (expected: string, paid: string) => {
  const e = new Decimal(expected);
  return new Decimal(paid).minus(e).abs().lte(e.times(AMOUNT_TOLERANCE));
};

const textMatches = (hint: string | null, description: string) =>
  !!hint && fold(description).includes(fold(hint));

/**
 * Qué tan bien un movimiento corresponde a una ocurrencia: null si no tiene nada que ver.
 * Monto dentro de la tolerancia, o texto del aviso dentro de la descripción.
 */
export function matchedBy(
  occurrence: { expectedAmount: string; matchHint: string | null },
  candidate: Pick<PaymentCandidate, 'description' | 'amount'>,
): RecurringPaymentSuggestion['matchedBy'] | null {
  const byAmount = amountMatches(occurrence.expectedAmount, candidate.amount);
  const byText = textMatches(occurrence.matchHint, candidate.description);
  if (byAmount && byText) return 'both';
  if (byText) return 'text';
  if (byAmount) return 'amount';
  return null;
}

const RANK = { both: 0, text: 1, amount: 2 } as const;

/** Sugerencias: primero las que coinciden en todo, después por texto, después por monto. */
export function suggestPayments(
  occurrence: { expectedAmount: string; matchHint: string | null },
  candidates: PaymentCandidate[],
  limit = 5,
): RecurringPaymentSuggestion[] {
  return candidates
    .flatMap((c) => {
      const match = matchedBy(occurrence, c);
      if (!match) return [];
      const distance = new Decimal(c.amount).minus(occurrence.expectedAmount).abs();
      return [{ c, match, distance }];
    })
    .sort(
      (a, b) =>
        RANK[a.match] - RANK[b.match] ||
        a.distance.comparedTo(b.distance) ||
        b.c.occurredAt.localeCompare(a.c.occurredAt),
    )
    .slice(0, limit)
    .map(({ c, match }) => ({
      transactionId: c.transactionId,
      description: c.description,
      amount: c.amount,
      currency: c.currency,
      occurredAt: c.occurredAt,
      matchedBy: match,
    }));
}
