import { cn } from '@/lib/utils';

/**
 * Variación contra el período anterior. `invert` para métricas donde menos es mejor (gastos).
 * Si antes no había nada, no muestra un porcentaje engañoso.
 */
export function Delta({
  current,
  previous,
  vs,
  invert = false,
  format,
}: {
  current: number;
  previous: number;
  vs: string;
  invert?: boolean;
  format: (n: number) => string;
}) {
  if (!previous) {
    return <span className="text-xs text-muted-foreground">sin datos {vs}</span>;
  }
  const pct = ((current - previous) / previous) * 100;
  const rounded = Math.round(pct);
  if (rounded === 0) {
    return <span className="text-xs text-muted-foreground tabular-nums">igual {vs}</span>;
  }
  const good = invert ? pct < 0 : pct > 0;
  const text =
    Math.abs(pct) > 999
      ? pct > 0
        ? '10×+'
        : '−99%'
      : `${pct > 0 ? '▲' : '▼'} ${Math.abs(rounded)}%`;
  return (
    <span
      className="inline-flex items-center gap-1.5 text-xs whitespace-nowrap tabular-nums"
      title={`${vs}: ${format(previous)}`}
    >
      <span className={cn('font-medium', good ? 'text-positive' : 'text-negative')}>{text}</span>
      <span className="text-muted-foreground">{vs}</span>
    </span>
  );
}
