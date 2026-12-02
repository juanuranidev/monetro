import { useQuery } from '@tanstack/react-query';
import { Line, LineChart, YAxis } from 'recharts';
import { type ChartConfig, ChartContainer } from '@/components/ui/chart';
import { Skeleton } from '@/components/ui/skeleton';
import { todayInput } from '@/lib/format';
import { yearlyDataQuery } from '@/lib/queries';

/**
 * Patrimonio mes a mes del año en curso: saldo de las cuentas no excluidas, en pesos (las cuentas en
 * dólares se convierten). Es el mismo dato que la card "Evolución del capital" del dashboard, sin
 * ejes ni etiquetas: solo la línea. Verde si el año va para arriba, rosa si baja.
 */
export function PatrimonySparkline() {
  const today = todayInput();
  const thisMonth = today.slice(0, 7);
  const { data, isPending } = useQuery(
    yearlyDataQuery({ currency: 'ARS', year: Number(today.slice(0, 4)), convert: 'true' }),
  );

  if (isPending) return <Skeleton className="h-14 w-full sm:w-72" />;

  // Los meses futuros repiten el saldo de hoy: no se dibujan.
  const points = (data?.months ?? [])
    .filter((m) => m.month <= thisMonth)
    .map((m) => ({ month: m.month, balance: Number(m.balance) }));
  if (points.length === 0) return null;

  const up = points.at(-1)!.balance >= points[0]!.balance;
  const config = {
    balance: { label: 'Patrimonio', color: up ? 'var(--positive)' : 'var(--negative)' },
  } satisfies ChartConfig;

  return (
    <div
      role="img"
      aria-label={`Patrimonio mes a mes: ${up ? 'sube' : 'baja'} en el año`}
      className="h-14 w-full sm:w-72"
    >
      <ChartContainer config={config} className="aspect-auto h-full w-full">
        <LineChart data={points} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Line
            dataKey="balance"
            type="monotone"
            stroke="var(--color-balance)"
            strokeWidth={2}
            dot={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>
    </div>
  );
}
