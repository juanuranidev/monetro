import type { Currency } from '@monetro/shared';

const TZ = 'America/Argentina/Buenos_Aires';

/** Solo para mostrar: los montos viajan y se guardan como string decimal. */
export const formatMoney = (amount: string, currency: Currency) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(Number(amount));

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    timeZone: TZ,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));

/** ISO → "AAAA-MM-DD" en hora de Argentina, para un `<input type="date">`. */
export const toDateInput = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));

/** "AAAA-MM-DD" → ISO al mediodía de Argentina (sin horario de verano), así no cambia de día por la zona. */
export const fromDateInput = (date: string) => `${date}T12:00:00-03:00`;

export const todayInput = () => toDateInput(new Date().toISOString());

/** Para el input de monto: sin ceros de más y con máximo 2 decimales ("154254000.0000" → "154254000", "12.345" → "12.35"). */
export const amountInput = (value: string | number) => String(Math.round(Number(value) * 100) / 100);

/** Acepta coma decimal ("1234,56"). */
export const normalizeAmount = (value: unknown) =>
  typeof value === 'string' ? value.trim().replace(',', '.') : value;

/** "AAAA-MM" → rango del mes completo en hora de Argentina. */
export function monthRange(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const lastDay = new Date(y, m, 0).getDate();
  return { from: `${month}-01T00:00:00-03:00`, to: `${month}-${lastDay}T23:59:59.999-03:00` };
}

export const currentMonth = () => todayInput().slice(0, 7);

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonth(month: string) {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const label = new Intl.DateTimeFormat('es-AR', { month: 'long', year: 'numeric' }).format(
    new Date(y, m - 1, 1),
  );
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** Encabezado de día para listas: "Hoy", "Ayer" o "lunes 24 de noviembre". */
export function formatDay(day: string) {
  const today = todayInput();
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  const yesterday = toDateInput(new Date(Date.now() - 86_400_000).toISOString());
  if (day === today) return 'Hoy';
  if (day === yesterday) return 'Ayer';
  const label = new Intl.DateTimeFormat('es-AR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  }).format(new Date(y, m - 1, d));
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/** "29 nov" */
export const formatShortDate = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { timeZone: TZ, day: 'numeric', month: 'short' })
    .format(new Date(iso))
    .replace('.', '');

/** "hace 3 min", "hace 2 h", "hace 4 días". */
export function formatAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' });
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  if (minutes < 60 * 24) return rtf.format(-Math.round(minutes / 60), 'hour');
  return rtf.format(-Math.round(minutes / 1440), 'day');
}
