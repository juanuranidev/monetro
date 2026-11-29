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

/** Acepta coma decimal ("1234,56"). */
export const normalizeAmount = (value: unknown) =>
  typeof value === 'string' ? value.trim().replace(',', '.') : value;
