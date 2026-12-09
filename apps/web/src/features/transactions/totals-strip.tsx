import type { TransactionTotalsUsd } from '@monetro/shared';
import { cn } from 'cn';
import { Money } from '@/components/money';
import { Skeleton } from '@/components/ui/skeleton';
import type { Totals } from './summary';

/**
 * Ingresos, gastos y neto del filtro, en una línea compacta por moneda. Siempre muestra las filas
 * (en 0 si el mes no tiene movimientos) para que el componente no cambie de alto.
 * `usd`: los mismos totales en USD (cada movimiento al dólar de su día), en una línea extra.
 * `loading`: las mismas filas con los valores en skeleton mientras llegan los datos.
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
  caption,
}: {
  totals: Totals[];
  usd?: TransactionTotalsUsd | null;
  loading?: boolean;
  className?: string;
  cardView?: boolean;
  usdExpense?: number;
  /** Qué movimientos suman: línea chica debajo de las filas. */
  caption?: React.ReactNode;
}) {
  // En carga se dibujan las mismas filas (una por moneda y la de USD) con el valor en skeleton:
  // así la franja mide lo mismo antes y después de que lleguen los datos.
  const bar = <Skeleton className="h-5 w-24" />;
  return (
    <div className={cn('grid w-full max-w-2xl gap-1.5', className)} aria-busy={loading}>
      {usd && (
        <TotalsRow
          label="USD"
          income={
            loading ? bar : <Money amount={usd.income} currency="USD" className="text-positive" />
          }
          expense={loading ? bar : <Money amount={usd.expense} currency="USD" />}
          last={{
            label: 'Neto',
            value: loading ? (
              bar
            ) : (
              <Money amount={Number(usd.income) - Number(usd.expense)} currency="USD" signed />
            ),
          }}
        />
      )}
      {totals.map((t) => (
        <TotalsRow
          key={t.currency}
          label={t.currency}
          income={
            loading ? (
              bar
            ) : (
              <Money amount={t.income} currency={t.currency} className="text-positive" />
            )
          }
          expense={loading ? bar : <Money amount={t.expense} currency={t.currency} />}
          last={
            cardView
              ? {
                  label: 'En dólares',
                  value: loading ? bar : <Money amount={usdExpense} currency="USD" />,
                }
              : {
                  label: 'Neto',
                  value: loading ? bar : <Money amount={t.net} currency={t.currency} signed />,
                }
          }
        />
      ))}
      <p
        className="h-4 truncate px-3.5 text-xs text-muted-foreground tabular-nums"
        aria-live="polite"
      >
        {!loading && caption}
      </p>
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
        'grid gap-1 rounded-lg bg-card px-3.5 py-2 text-sm ring-1 ring-foreground/[0.06]',
        'sm:flex sm:h-9 sm:items-center sm:justify-between sm:gap-x-4 sm:py-0',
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
    <span className="flex items-baseline justify-between gap-1.5">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-medium tabular-nums">{children}</span>
    </span>
  );
}
