import { ArrowDownLeft, ArrowUpRight, Equal, type LucideIcon } from 'lucide-react';
import { Money } from '@/components/money';
import { Card, CardContent } from '@/components/ui/card';
import type { Totals } from './summary';

/** Ingresos, gastos y neto del filtro completo, una fila por moneda. */
export function TotalsStrip({ totals }: { totals: Totals[] }) {
  if (totals.length === 0) return null;
  return (
    <div className="grid gap-3">
      {totals.map((t) => (
        <Card key={t.currency} className="py-0 shadow-none">
          <CardContent className="grid grid-cols-1 divide-y px-0 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            <Stat icon={ArrowDownLeft} label={`Ingresos ${t.currency}`} tone="positive">
              {t.income ? (
                <Money amount={t.income} currency={t.currency} className="text-positive" />
              ) : (
                <Empty />
              )}
            </Stat>
            <Stat icon={ArrowUpRight} label={`Gastos ${t.currency}`} tone="negative">
              {t.expense ? <Money amount={t.expense} currency={t.currency} /> : <Empty />}
            </Stat>
            <Stat icon={Equal} label={`Neto ${t.currency}`}>
              <Money amount={t.net} currency={t.currency} signed />
            </Stat>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function Empty() {
  return <span className="text-muted-foreground">—</span>;
}

/** Una métrica: ícono y etiqueta chicos arriba, monto grande abajo. El color de la flecha sigue la regla de la app (entra = esmeralda, sale = rosa). */
function Stat({
  icon: Icon,
  label,
  tone,
  children,
}: {
  icon: LucideIcon;
  label: string;
  tone?: 'positive' | 'negative';
  children: React.ReactNode;
}) {
  return (
    <div className="grid min-w-0 gap-2 px-5 py-4">
      <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <Icon
          className={
            tone === 'positive'
              ? 'size-3.5 text-positive'
              : tone === 'negative'
                ? 'size-3.5 text-negative'
                : 'size-3.5'
          }
        />
        {label}
      </span>
      <span className="truncate text-2xl font-semibold tracking-tight tabular-nums">
        {children}
      </span>
    </div>
  );
}
