import type { Currency, DashboardFixedDeposits, FixedDeposit } from '@monetro/shared';
import { daysBetweenDates } from '@monetro/shared';
import { Decimal } from 'decimal.js';

/**
 * Plazos fijos para el dashboard: vigentes y vencidos sin cobrar, en `currency`.
 * Convierte con la venta del dólar, igual que el resto del dashboard. Sin cotización, lo que está
 * en la otra moneda queda afuera (se cuenta en `excluded`).
 */
export function fixedDepositsForDashboard(
  deposits: FixedDeposit[],
  currency: Currency,
  sell: string | null,
  today: string,
): DashboardFixedDeposits {
  const items: DashboardFixedDeposits['items'] = [];
  let excluded = 0;
  for (const fd of deposits) {
    if (fd.status === 'cobrado') continue;
    if (fd.currency !== currency && sell === null) {
      excluded += 1;
      continue;
    }
    const convert = (amount: string) => {
      const value = new Decimal(amount);
      if (fd.currency === currency) return value;
      return currency === 'USD' ? value.div(sell!) : value.times(sell!);
    };
    items.push({
      id: fd.id,
      bankName: fd.accountName,
      bankEmoji: fd.accountEmoji,
      label: fd.label,
      status: fd.status,
      principal: convert(fd.principal).toFixed(2),
      value: convert(fd.value).toFixed(2),
      interest: convert(fd.interest).toFixed(2),
      maturityDate: fd.maturityDate,
      daysLeft: daysBetweenDates(today, fd.maturityDate),
    });
  }
  items.sort((a, b) => a.maturityDate.localeCompare(b.maturityDate));
  return { items, excluded };
}
