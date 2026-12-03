import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, YAxis } from 'recharts';
import type { Currency } from '@monetro/shared';
import { type ChartConfig, ChartContainer } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { todayInput } from '@/lib/format';
import { yearlyDataQuery } from '@/lib/queries';

/**
 * Capital de una cuenta mes a mes del año en curso: su saldo disponible más sus plazos fijos (todos,
 * no solo uno). Es el mismo dato que la card "Evolución del capital total", filtrado a la cuenta, sin
 * ejes ni etiquetas: la línea y un sombreado verde debajo. Los meses futuros no se dibujan.
 */
export function PatrimonySparkline({
  accountId,
  currency,
}: {
  accountId: string;
  currency: Currency;
}) {
  const today = todayInput();
  const thisMonth = today.slice(0, 7);
  const { data, isPending } = useQuery(
    yearlyDataQuery({
      currency,
      year: Number(today.slice(0, 4)),
      accountId,
      convert: 'false',
    }),
  );

  if (isPending) return <Skeleton className="h-20 w-full sm:w-96" />;

  const points = (data?.months ?? [])
    .filter((m) => m.month <= thisMonth)
    .map((m) => ({ month: m.month, balance: Number(m.balance) }));
  if (points.length === 0) return null;

  const up = points.at(-1)!.balance >= points[0]!.balance;
  const config = {
    balance: { label: 'Capital de la cuenta', color: 'var(--positive)' },
  } satisfies ChartConfig;

  return (
    <div
      role="img"
      aria-label={`Capital de la cuenta mes a mes: ${up ? 'sube' : 'baja'} en el año`}
      className="h-20 w-full sm:w-96"
    >
      <ChartContainer config={config} className="aspect-auto h-full w-full">
        <AreaChart data={points} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <defs>
            <linearGradient id="patrimony-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--positive)" stopOpacity={0.45} />
              <stop offset="100%" stopColor="var(--positive)" stopOpacity={0.12} />
            </linearGradient>
          </defs>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Area
            dataKey="balance"
            type="monotone"
            stroke="var(--color-balance)"
            strokeWidth={2}
            fill="url(#patrimony-fill)"
            dot={false}
            isAnimationActive={false}
          />
        </AreaChart>
      </ChartContainer>
    </div>
  );
}
