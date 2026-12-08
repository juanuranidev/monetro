import type { TransactionType } from './transaction-type.js';

/**
 * Importación de movimientos desde el Excel de Santander a una cuenta ya existente. Se compara con lo
 * que ya hay en la cuenta: faltantes (se crean), iguales (se ignoran) y modificados (existen pero
 * cambiaron descripción, monto o tipo).
 */

export type AccountMovementsImportStatus = 'create' | 'identical' | 'modified';

export interface AccountMovementsImportExisting {
  id: string;
  type: TransactionType;
  /** Positivo. */
  amount: string;
  description: string;
}

export interface AccountMovementsImportRow {
  /** AAAA-MM-DD. */
  date: string;
  description: string;
  type: TransactionType;
  /** Positivo: el tipo dice si suma o resta. */
  amount: string;
  status: AccountMovementsImportStatus;
  /** Movimiento de la cuenta que se empareja (null si falta). */
  existing: AccountMovementsImportExisting | null;
  /** Qué cambió respecto del existente. Vacío si es igual o falta. */
  changes: ('description' | 'amount' | 'type')[];
  /** Hay más de un movimiento posible: se trata como faltante. */
  ambiguous: boolean;
}

export interface AccountMovementsImportPreview {
  counts: { create: number; identical: number; modified: number };
  rows: AccountMovementsImportRow[];
}

export interface AccountMovementsImportResult {
  created: number;
  replaced: number;
  identical: number;
}
