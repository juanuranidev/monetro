import type { RecurringOccurrenceStatus } from '@monetro/shared';

/** Lo que hace falta para saber si un gasto fijo toca en un mes. */
export interface Schedule {
  dayOfMonth: number;
  startPeriod: string;
  endPeriod: string | null;
  intervalMonths: number;
}

/** Meses desde el año 0, para restar períodos "AAAA-MM". */
export const monthIndex = (period: string) => {
  const [year, month] = period.split('-').map(Number) as [number, number];
  return year * 12 + month - 1;
};

/** Toca en `period` ("AAAA-MM"): entre inicio y fin inclusive, cada `intervalMonths` desde el inicio. */
export function isActiveIn({ startPeriod, endPeriod, intervalMonths }: Schedule, period: string) {
  if (period < startPeriod || (endPeriod !== null && period > endPeriod)) return false;
  return (monthIndex(period) - monthIndex(startPeriod)) % intervalMonths === 0;
}

/** Fecha de vencimiento "AAAA-MM-DD". Si el mes no tiene ese día, vence el último. */
export function dueDateIn(period: string, dayOfMonth: number) {
  const [year, month] = period.split('-').map(Number) as [number, number];
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const day = Math.min(dayOfMonth, lastDay);
  return `${period}-${String(day).padStart(2, '0')}`;
}

/** Pendiente hasta el día de vencimiento inclusive; vencido después. Las fechas son "AAAA-MM-DD". */
export function statusOf(dueDate: string, today: string): RecurringOccurrenceStatus {
  return dueDate < today ? 'overdue' : 'pending';
}
