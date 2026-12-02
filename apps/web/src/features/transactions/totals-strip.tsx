import type { TransactionTotalsUsd } from '@monetro/shared';
import { cn } from 'cn';
import { Money } from '@/components/money';
import type { Totals } from './summary';

/**
 * Ingresos, gastos y neto del filtro, en una línea compacta por moneda: cada valor separado a lo
 * ancho de la tarjeta (space-between) y con un ancho máximo para no ocupar toda la pantalla.
 * Con "—" cuando no hay datos. Usado en movimientos, cuentas y tarjetas.
 * `usd`: los mismos totales en USD (cada movimiento al dólar de su día), en una línea extra.
 */
export function TotalsStrip({
  totals,
  usd,
  className,
}: {
  totals: Totals[];
  usd?: TransactionTotalsUsd | null;
  className?: string;
}) {
  if (totals.length === 0 && !usd) return null;
  return (
    <div className={cn('grid w-full max-w-2xl gap-1.5', className)}>
      {usd && (
        <TotalsRow
          label="USD"
          income={<Amount value={usd.income} currency="USD" tone="income" />}
          expense={<Amount value={usd.expense} currency="USD" tone="expense" />}
          net={<Money amount={Number(usd.income) - Number(usd.expense)} currency="USD" signed />}
        />
      )}
      {totals.map((t) => (
        <TotalsRow
          key={t.currency}
          label={t.currency}
          income={<Amount value={t.income} currency={t.currency} tone="income" />}
          expense={<Amount value={t.expense} currency={t.currency} tone="expense" />}
          net={<Money amount={t.net} currency={t.currency} signed />}
        />
      ))}
    </div>
  );
}

function TotalsRow({
  label,
  income,
  expense,
  net,
}: {
  label: string;
  income: React.ReactNode;
  expense: React.ReactNode;
  net: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 rounded-lg bg-card px-3.5 py-2 text-sm ring-1 ring-foreground/[0.06]">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Stat label="Ingresos">{income}</Stat>
      <Stat label="Gastos">{expense}</Stat>
      <Stat label="Neto">{net}</Stat>
    </div>
  );
}

function Amount({
  value,
  currency,
  tone,
}: {
  value: string | number;
  currency: Totals['currency'];
  tone: 'income' | 'expense';
}) {
  if (!Number(value)) return <span className="text-muted-foreground">—</span>;
  return (
    <Money
      amount={value}
      currency={currency}
      className={tone === 'income' ? 'text-positive' : undefined}
    />
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-baseline gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{children}</span>
    </span>
  );
}
