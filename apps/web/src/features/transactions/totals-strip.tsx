import type { TransactionTotalsUsd } from '@monetro/shared';
import { Money } from '@/components/money';
import type { Totals } from './summary';

/**
 * Ingresos, gastos y neto del filtro completo, en una sola línea compacta por moneda.
 * Con "—" cuando no hay datos. Usado en movimientos, cuentas y tarjetas.
 * `usd`: los mismos totales en USD (cada movimiento al dólar de su día), en una línea extra.
 */
export function TotalsStrip({
  totals,
  usd,
}: {
  totals: Totals[];
  usd?: TransactionTotalsUsd | null;
}) {
  if (totals.length === 0 && !usd) return null;
  return (
    <div className="grid gap-1.5">
      {usd && (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg px-4 py-2 text-sm ring-1 ring-foreground/[0.06]">
          <span className="w-8 text-xs font-medium text-muted-foreground">USD</span>
          <Stat label="Ingresos">
            {Number(usd.income) ? (
              <Money amount={usd.income} currency="USD" className="text-positive" />
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Stat>
          <Stat label="Gastos">
            {Number(usd.expense) ? (
              <Money amount={usd.expense} currency="USD" />
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Stat>
          <Stat label="Neto">
            <Money amount={Number(usd.income) - Number(usd.expense)} currency="USD" signed />
          </Stat>
        </div>
      )}
      {totals.map((t) => (
        <div
          key={t.currency}
          className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-lg px-4 py-2 text-sm ring-1 ring-foreground/[0.06]"
        >
          <span className="w-8 text-xs font-medium text-muted-foreground">{t.currency}</span>
          <Stat label="Ingresos">
            {t.income ? (
              <Money amount={t.income} currency={t.currency} className="text-positive" />
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Stat>
          <Stat label="Gastos">
            {t.expense ? (
              <Money amount={t.expense} currency={t.currency} />
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
          </Stat>
          <Stat label="Neto">
            <Money amount={t.net} currency={t.currency} signed />
          </Stat>
        </div>
      ))}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <span className="flex items-baseline gap-2">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="font-semibold tabular-nums">{children}</span>
    </span>
  );
}
