import {
  currentMonth,
  importRangeSchema,
  isEmptyRange,
  normalizeRange,
  type ImportRange,
} from '@monetro/shared';
import { DomainError } from './domain-error.js';

/**
 * Lee el límite de fechas que manda la persona al importar. Acepta el JSON como texto (campo de un
 * formulario multipart) o como objeto. Sin valor, la v1 usa el mes actual.
 * Si el rango no tiene días posibles, lanza error antes de leer el archivo: no se crea nada.
 */
export function parseImportRange(raw: unknown): ImportRange {
  let input: unknown = raw;
  if (typeof raw === 'string') {
    try {
      input = JSON.parse(raw);
    } catch {
      throw new DomainError('VALIDATION_ERROR', 'El rango de fechas no es válido.');
    }
  }
  if (input === undefined || input === null || input === '') {
    input = { mode: 'month', month: currentMonth() };
  }
  const parsed = importRangeSchema.safeParse(input);
  if (!parsed.success) {
    throw new DomainError('VALIDATION_ERROR', 'El rango de fechas no es válido.');
  }
  const range = normalizeRange(parsed.data);
  if (isEmptyRange(range)) {
    throw new DomainError(
      'VALIDATION_ERROR',
      'El rango está vacío: la fecha "desde" es posterior a la de "hasta". No se creó nada.',
    );
  }
  return range;
}
