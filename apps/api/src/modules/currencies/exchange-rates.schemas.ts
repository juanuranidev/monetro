import { z } from 'zod';

/** Casas que publica ArgentinaDatos (fuente: DolarApi). */
export const EXCHANGE_CASAS = [
  'oficial',
  'blue',
  'bolsa',
  'contadoconliqui',
  'cripto',
  'mayorista',
  'solidario',
  'turista',
] as const;
export type ExchangeCasa = (typeof EXCHANGE_CASAS)[number];

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Fecha en formato AAAA-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Fecha inválida');
const isoDate = isoDateSchema;

export const exchangeCasaSchema = z.enum(EXCHANGE_CASAS, 'Casa de cambio desconocida');

/** Máximo de días por carga: una llamada a la API por día faltante. */
export const MAX_RANGE_DAYS = 366;
const DAY_MS = 24 * 60 * 60 * 1000;

export const loadRangeSchema = z
  .object({
    casa: exchangeCasaSchema,
    from: isoDate,
    to: isoDate,
  })
  .refine((r) => r.from <= r.to, { message: 'El desde es posterior al hasta', path: ['from'] })
  .refine(
    (r) =>
      Date.parse(`${r.to}T00:00:00Z`) - Date.parse(`${r.from}T00:00:00Z`) <=
      (MAX_RANGE_DAYS - 1) * DAY_MS,
    { message: `Como máximo ${MAX_RANGE_DAYS} días por carga`, path: ['to'] },
  );
export type LoadRangeInput = z.infer<typeof loadRangeSchema>;
