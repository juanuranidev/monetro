import { formatMonth, shiftMonth, todayInput } from '@/lib/format';

export const RANGE_PRESETS = [
  { value: 'month', label: 'Este mes' },
  { value: 'prev', label: 'Mes anterior' },
  { value: '30d', label: 'Últimos 30 días' },
  { value: '90d', label: 'Últimos 90 días' },
  { value: 'year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
] as const;
export type RangePreset = (typeof RANGE_PRESETS)[number]['value'];

export interface DateRange {
  from: string;
  to: string;
}

export const lastDay = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return `${month}-${String(new Date(y, m, 0).getDate()).padStart(2, '0')}`;
};

const daysAgo = (date: string, n: number) => {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - n);
  return d.toISOString().slice(0, 10);
};

export function presetRange(preset: Exclude<RangePreset, 'custom'>): DateRange {
  const today = todayInput();
  const month = today.slice(0, 7);
  switch (preset) {
    case 'month':
      return { from: `${month}-01`, to: lastDay(month) };
    case 'prev': {
      const prev = shiftMonth(month, -1);
      return { from: `${prev}-01`, to: lastDay(prev) };
    }
    case '30d':
      return { from: daysAgo(today, 29), to: today };
    case '90d':
      return { from: daysAgo(today, 89), to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  }
}

/** Etiqueta de la comparación: el mes anterior por nombre si el rango es un mes entero. */
export function comparisonLabel({ from, to }: DateRange) {
  if (
    from.slice(0, 7) !== to.slice(0, 7) ||
    from.slice(8) !== '01' ||
    to !== lastDay(to.slice(0, 7))
  )
    return 'vs período ant.';
  const [y, m] = shiftMonth(from.slice(0, 7), -1).split('-').map(Number) as [number, number];
  return `vs ${new Intl.DateTimeFormat('es-AR', { month: 'short' }).format(new Date(y, m - 1, 1)).replace('.', '')}`;
}

/**
 * Rango de meses de las cards de gastos con tarjeta: el del filtro global, y si es más corto, los
 * últimos seis meses hasta su fin, para que el gráfico no quede con una sola barra.
 */
export function cardSpendingRange({ from, to }: DateRange): { from: string; to: string } {
  const end = to.slice(0, 7);
  const sixBack = shiftMonth(end, -5);
  const start = from.slice(0, 7);
  return { from: start < sixBack ? start : sixBack, to: end };
}

/** Si el rango son meses enteros, devuelve el primero y el último ("AAAA-MM"); si no, null. */
export function wholeMonths({ from, to }: DateRange) {
  const last = to.slice(0, 7);
  return from.slice(8) === '01' && to === lastDay(last) ? { first: from.slice(0, 7), last } : null;
}

const shortMonth = (month: string) => formatMonth(month).split(' ')[0]!.slice(0, 3);

/** Texto corto del período elegido: "Diciembre 2026", "Ene – Nov 2026" o las fechas sueltas. */
export function rangeLabel(range: DateRange) {
  const months = wholeMonths(range);
  if (!months)
    return `${range.from.split('-').reverse().join('/')} – ${range.to.split('-').reverse().join('/')}`;
  if (months.first === months.last) return formatMonth(months.first);
  const [y1, y2] = [months.first.slice(0, 4), months.last.slice(0, 4)];
  return y1 === y2
    ? `${shortMonth(months.first)} – ${shortMonth(months.last)} ${y1}`
    : `${shortMonth(months.first)} ${y1} – ${shortMonth(months.last)} ${y2}`;
}
