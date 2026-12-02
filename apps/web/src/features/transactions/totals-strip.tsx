import type { TransactionTotalsUsd } from '@monetro/shared';
import { cn } from 'cn';
import { Money } from '@/components/money';
import { Skeleton } from '@/components/ui/skeleton';
import type { Totals } from './summary';

/**
 * Ingresos, gastos y neto del filtro, en una línea compacta por moneda. Siempre muestra las filas
 * (en 0 si el mes no tiene movimientos) para que el componente no cambie de alto.
 * `usd`: los mismos totales en USD (cada movimiento al dólar de su día), en una línea extra.
 * `loading`: esqueleto con el mismo alto mientras llegan los datos.
 * `cardView`: pantallas de tarjeta de crédito. No muestra el neto; en su lugar, los gastos en USD
 * de todos los consumos del filtro (`usdExpense`).
 */
export function TotalsStrip({
  totals,
  usd,
  loading,
  className,
  cardView,
  usdExpense = 0,
}: {
  totals: Totals[];
  usd?: TransactionTotalsUsd | null;
  loading?: boolean;
  className?: string;
  cardView?: boolean;
  usdExpense?: number;
}) {
  if (loading) {
    return <Skeleton className={cn('h-8 w-full max-w-2xl rounded-lg', className)} />;
  }
  return (
    <div className={cn('grid w-full max-w-2xl gap-1.5', className)}>
      {usd && (
        <TotalsRow
          label="USD"
          income={<Money amount={usd.income} currency="USD" className="text-positive" />}
          expense={<Money amount={usd.expense} currency="USD" />}
          last={{
            label: 'Neto',
            value: (
              <Money amount={Number(usd.income) - Number(usd.expense)} currency="USD" signed />
            ),
          }}
        />
      )}
      {totals.map((t) => (
        <TotalsRow
          key={t.currency}
          label={t.currency}
          income={<Money amount={t.income} currency={t.currency} className="text-positive" />}
          expense={<Money amount={t.expense} currency={t.currency} />}
          last={
            cardView
              ? { label: 'En dólares', value: <Money amount={usdExpense} currency="USD" /> }
              : { label: 'Neto', value: <Money amount={t.net} currency={t.currency} signed /> }
          }
        />
      ))}
    </div>
  );
}

function TotalsRow({
  label,
  income,
  expense,
  last,
}: {
  label: string;
  income: React.ReactNode;
  expense: React.ReactNode;
  last: { label: string; value: React.ReactNode };
}) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-lg bg-card px-3.5 text-sm ring-1 ring-foreground/[0.06]',
        'min-h-8 py-1 sm:h-8 sm:py-0',
      )}
    >
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      <Stat label="Ingresos">{income}</Stat>
      <Stat label="Gastos">{expense}</Stat>
      <Stat label={last.label}>{last.value}</Stat>
    </div>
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
