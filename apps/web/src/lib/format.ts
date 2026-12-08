import type { Currency, DateFormat } from '@monetro/shared';

const TZ = 'America/Argentina/Buenos_Aires';

/**
 * Formato de fecha elegido en Configuración. Se guarda en el usuario y se aplica al cargar la app y al
 * guardar la preferencia; las pantallas que ya están abiertas lo toman al volver a pintarse.
 */
let currentDateFormat: DateFormat = 'dd mmm yyyy';

export function setDateFormat(format: DateFormat) {
  currentDateFormat = format;
}

/** Solo para mostrar: los montos viajan y se guardan como string decimal. */
export const formatMoney = (amount: string, currency: Currency) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency }).format(Number(amount));

/**
 * Fechas YYYY-MM-DD sin hora: al mediodía UTC, para que no caigan al día anterior en Argentina.
 * Se muestra según el formato elegido en Configuración. Siempre día, mes y año, en ese orden.
 */
/** La fecha con un formato dado (la vista previa usa el elegido, aunque todavía no esté guardado). */
export const formatDateWith = (iso: string, format: DateFormat) => {
  const date = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);
  if (format === 'dd mmm yyyy')
    return new Intl.DateTimeFormat('es-AR', {
      timeZone: TZ,
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(date);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const separator = { 'dd/mm/yyyy': '/', 'dd-mm-yyyy': '-', 'dd.mm.yyyy': '.', 'dd mm yyyy': ' ' }[
    format
  ];
  return [part('day'), part('month'), part('year')].join(separator);
};

/** Fechas YYYY-MM-DD sin hora: al mediodía UTC, para que no caigan al día anterior en Argentina. */
export const formatDate = (iso: string) => formatDateWith(iso, currentDateFormat);

/** Fechas sin hora ("AAAA-MM-DD") van al mediodía UTC, para que no caigan al día anterior en Argentina. */
const toDate = (iso: string) =>
  new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T12:00:00Z` : iso);

/** Día y mes en el formato elegido en Configuración, sin año: "03 dic" o "03/12". */
const dayMonth = (date: Date) => {
  if (currentDateFormat === 'dd mmm yyyy') {
    const es = new Intl.DateTimeFormat('es-AR', {
      timeZone: TZ,
      day: '2-digit',
      month: 'short',
    }).formatToParts(date);
    const value = (type: string) => es.find((p) => p.type === type)?.value ?? '';
    return `${value('day')} ${value('month').replace('.', '')}`;
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ,
    day: '2-digit',
    month: '2-digit',
  }).formatToParts(date);
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  const separator = { 'dd/mm/yyyy': '/', 'dd-mm-yyyy': '-', 'dd.mm.yyyy': '.', 'dd mm yyyy': ' ' }[
    currentDateFormat
  ];
  return [part('day'), part('month')].join(separator);
};

/**
 * Para listas: igual que `formatDate` (respeta el formato elegido en Configuración) pero sin el año
 * cuando es el año actual: "03 dic" en lugar de "03 de dic de 2026".
 */
export const formatDateInList = (iso: string) => {
  const date = toDate(iso);
  const yearOf = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric' }).format(d);
  return yearOf(date) === yearOf(new Date()) ? dayMonth(date) : formatDate(iso);
};

/** ISO → "AAAA-MM-DD" en hora de Argentina, para un `<input type="date">`. */
export const toDateInput = (iso: string) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(iso));

/** "AAAA-MM-DD" → ISO al mediodía de Argentina (sin horario de verano), así no cambia de día por la zona. */
export const fromDateInput = (date: string) => `${date}T12:00:00-03:00`;

export const todayInput = () => toDateInput(new Date().toISOString());

/**
 * Pasa lo que escribe el usuario a un string decimal con punto ("1.234,56" → "1234.56").
 * Con coma, los puntos son separadores de miles. Sin coma, "1.500" cuenta como miles y "1.5" como decimal.
 */
export const normalizeAmount = (value: unknown) => {
  if (typeof value !== 'string') return value;
  const v = value.trim();
  if (v.includes(',')) return v.replaceAll('.', '').replace(',', '.');
  if (/^\d{1,3}(\.\d{3})+$/.test(v)) return v.replaceAll('.', '');
  return v;
};

/** Monto con separador de miles y coma decimal (es-AR), máximo 2 decimales. Si no es un número, lo deja como está. */
export const formatAmountField = (value: string) => {
  const n = Number(normalizeAmount(value));
  if (value.trim() === '' || Number.isNaN(n)) return value;
  return new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 }).format(n);
};

/** Valor del formulario al editar: decimal con punto, máximo 2 decimales y sin ceros de más ("154254000.0000" → "154254000"). */
export const amountInput = (value: string | number) =>
  String(Math.round(Number(value) * 100) / 100);

type Registered = {
  onBlur: (e: { target: unknown; type?: unknown }) => unknown;
  ref: (el: HTMLInputElement | null) => void;
};

/**
 * Muestra el monto con separadores (es-AR) al cargar y al salir del campo. El valor del formulario
 * sigue siendo el decimal con punto: solo cambia lo que se ve. Mientras se escribe no se toca.
 */
export const withAmountFormat = <T extends Registered>(reg: T): T => ({
  ...reg,
  ref: (el: HTMLInputElement | null) => {
    reg.ref(el);
    if (el && document.activeElement !== el) el.value = formatAmountField(el.value);
  },
  onBlur: (e: { target: unknown; type?: unknown }) => {
    const result = reg.onBlur(e);
    const input = e.target as HTMLInputElement;
    input.value = formatAmountField(input.value);
    return result;
  },
});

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

/** Día y mes en el formato elegido en Configuración: "29 nov" o "29/11". */
export const formatShortDate = (iso: string) => dayMonth(toDate(iso));

/** "hace 3 min", "hace 2 h", "hace 4 días". */
export function formatAgo(iso: string) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000);
  const rtf = new Intl.RelativeTimeFormat('es-AR', { numeric: 'auto' });
  if (minutes < 60) return rtf.format(-minutes, 'minute');
  if (minutes < 60 * 24) return rtf.format(-Math.round(minutes / 60), 'hour');
  return rtf.format(-Math.round(minutes / 1440), 'day');
}

/**
 * "Valor a hoy" de Plazos fijos: capital más interés ganado, siempre. No sigue la preferencia
 * `includeAccruedInterest` (esa decide el `value` que suman los totales de capital). Se suma en
 * diezmilésimas para no arrastrar errores de punto flotante.
 */
export const todayValue = (d: { principal: string; interest: string }) =>
  ((Math.round(Number(d.principal) * 1e4) + Math.round(Number(d.interest) * 1e4)) / 1e4).toFixed(4);
