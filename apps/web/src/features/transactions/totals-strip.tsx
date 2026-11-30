import { Money } from '@/components/money';
import { Card, CardContent } from '@/components/ui/card';
import type { Totals } from './summary';

/** Ingresos, gastos y neto del filtro completo, una fila por moneda. */
export function TotalsStrip({ totals }: { totals: Totals[] }) {
  if (totals.length === 0) return null;
  return (
    <div className="grid gap-3">
      {totals.map((t) => (
        <Card key={t.currency} className="py-0">
          <CardContent className="grid grid-cols-3 divide-x px-0">
            <Stat label={`Ingresos ${t.currency}`}>
              {t.income ? (
                <Money amount={t.income} currency={t.currency} className="text-positive" />
              ) : (
                '—'
              )}
            </Stat>
            <Stat label={`Gastos ${t.currency}`}>
              {t.expense ? <Money amount={t.expense} currency={t.currency} /> : '—'}
            </Stat>
            <Stat label="Neto">
              <Money amount={t.net} currency={t.currency} signed />
            </Stat>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="truncate text-base font-semibold sm:text-lg">{children}</span>
    </div>
  );
}
