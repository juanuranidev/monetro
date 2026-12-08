import { DomainError } from '../../../common/domain-error.js';
import readXlsxFile from 'read-excel-file/node';

/** Filas de la primera hoja de un .xlsx. Error de validación si el archivo no se puede abrir. */
export async function readExcelRows(file: Buffer): Promise<unknown[][]> {
  try {
    const sheets = (await readXlsxFile(file)) as unknown as { data: unknown[][] }[];
    if (!sheets[0]) throw new Error('sin hojas');
    return sheets[0].data;
  } catch {
    throw new DomainError('VALIDATION_ERROR', 'No pude abrir el Excel de movimientos.');
  }
}

/** Mediodía en Buenos Aires: un movimiento cae en su día sin depender de la zona horaria. */
export const atNoon = (day: string) => `${day}T12:00:00-03:00`;
