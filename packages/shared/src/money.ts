import { z } from 'zod';

/**
 * Montos como string decimal ("1234.5"), nunca como number, para no perder precisión.
 * Entra en numeric(20,4): hasta 16 enteros y 4 decimales.
 */
export const amountSchema = z
  .string()
  .trim()
  .regex(/^\d{1,16}(\.\d{1,4})?$/, 'Ingresá un monto válido, con hasta 4 decimales');

export const positiveAmountSchema = amountSchema.refine(
  (v) => /[1-9]/.test(v),
  'El monto tiene que ser mayor a 0',
);

/**
 * Lo que escribe una persona con coma decimal argentina ("11.382,41") pasa a punto ("11382.41").
 * Sin coma no cambia nada, así que "1234.5" sigue igual.
 */
export const commaToPoint = (value: string) =>
  value.includes(',') ? value.replaceAll('.', '').replace(',', '.') : value;
