import { z } from 'zod';
import { todayInBuenosAires } from './fixed-deposits.js';

/**
 * Límite de fechas para importar. Los límites son días de calendario (AAAA-MM-DD, zona
 * America/Argentina/Buenos_Aires) e inclusivos. Se compara por día, nunca por instante.
 */

const isoDay = z.iso.date({ error: 'Ingresá una fecha válida' });

export const IMPORT_RANGE_MODES = ['all', 'until', 'range', 'month'] as const;
export type ImportRangeMode = (typeof IMPORT_RANGE_MODES)[number];

export const importRangeSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('all') }),
  z.object({ mode: z.literal('until'), to: isoDay }),
  z.object({ mode: z.literal('range'), from: isoDay, to: isoDay }),
  z.object({
    mode: z.literal('month'),
    month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Elegí un mes'),
  }),
]);
export type ImportRangeInput = z.input<typeof importRangeSchema>;

/** Rango ya normalizado. `null` = sin límite de ese lado. */
export interface ImportRange {
  from: string | null;
  to: string | null;
}

/** Último día de un mes "AAAA-MM" (usa aritmética de calendario, sin zona horaria). */
const lastDayOf = (month: string) => {
  const [y, m] = month.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
};

/** Convierte la entrada validada en un rango con límites concretos. */
export function normalizeRange(input: ImportRangeInput): ImportRange {
  const r = importRangeSchema.parse(input);
  switch (r.mode) {
    case 'all':
      return { from: null, to: null };
    case 'until':
      return { from: null, to: r.to };
    case 'range':
      return { from: r.from, to: r.to };
    case 'month':
      return { from: `${r.month}-01`, to: lastDayOf(r.month) };
  }
}

/** Un día "AAAA-MM-DD" entra en el rango (límites inclusivos). */
export function inRange(day: string, range: ImportRange): boolean {
  if (range.from !== null && day < range.from) return false;
  if (range.to !== null && day > range.to) return false;
  return true;
}

/** Rango sin días posibles (desde después de hasta). */
export function isEmptyRange(range: ImportRange): boolean {
  return range.from !== null && range.to !== null && range.from > range.to;
}

/** Mes actual en Argentina, como "AAAA-MM". */
export const currentMonth = (now: Date = new Date()) => todayInBuenosAires(now).slice(0, 7);

/** Atajo "Solo este mes": el mes actual completo en Argentina. */
export const currentMonthRange = (now: Date = new Date()): ImportRange =>
  normalizeRange({ mode: 'month', month: currentMonth(now) });

/** Primer día del mes (AAAA-MM-01) en el que cae un instante, en Buenos Aires. */
export const monthStartDay = (instant: Date) => `${todayInBuenosAires(instant).slice(0, 7)}-01`;
