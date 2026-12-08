import type { Currency, TransactionType } from '@monetro/shared';
import { useQuery } from '@tanstack/react-query';
import { TruncatedText } from '@/components/truncated-text';
import { formatMoney } from '@/lib/format';
import { dollarRateQuery, settingsQuery } from '@/lib/queries';

/** Descripción según Preferencias: completa en varias líneas, o recortada en una. */
export function MovementDescription({ text }: { text: string }) {
  const { data: settings } = useQuery(settingsQuery);
  if (settings?.fullDescriptions)
    return <span className="min-w-0 font-medium wrap-anywhere">{text}</span>;
  return (
    <TruncatedText className="min-w-0 font-medium" maxChars={settings?.descriptionMaxChars ?? null}>
      {text}
    </TruncatedText>
  );
}

/** Monto con signo y, si la preferencia está prendida, su equivalente en dólares debajo. */
export function MovementAmount({
  type,
  amount,
  currency,
}: {
  type: TransactionType;
  amount: string;
  currency: Currency;
}) {
  const { data: settings } = useQuery(settingsQuery);
  const { data: dollar } = useQuery(dollarRateQuery);
  const rate = settings?.showUsdEquivalent && currency === 'ARS' ? dollar?.sell : null;
  return (
    <>
      {type === 'income' ? '+' : '−'}
      {formatMoney(amount, currency)}
      {rate && (
        <span className="block text-xs font-normal text-muted-foreground">
          {formatMoney(String(Number(amount) / Number(rate)), 'USD')}
        </span>
      )}
    </>
  );
}
