import type { TransactionType } from './transaction-type.js';

/**
 * Importación de una cuenta desde los archivos del banco: el resumen en PDF (obligatorio) y el Excel
 * de movimientos (opcional). Nada se crea hasta confirmar; la vista previa es lo que se va a crear.
 */

export interface AccountImportMovement {
  /** AAAA-MM-DD. */
  date: string;
  description: string;
  type: TransactionType;
  /** Positivo: el tipo dice si suma o resta. */
  amount: string;
  /** Ya hay un movimiento igual en la cuenta (fecha, monto y descripción): no se crea. */
  duplicate: boolean;
  /** Es el movimiento de un plazo fijo que ya se crea desde la tabla de plazos: no se crea dos veces. */
  coveredByFixedDeposit: boolean;
}

export interface AccountImportFixedDeposit {
  startDate: string;
  maturityDate: string;
  principal: string;
  tna: string;
  /** Número de plazo fijo que trae el resumen. */
  number: string;
  duplicate: boolean;
}

export interface AccountImportPreview {
  bank: { id: string; name: string };
  account: {
    name: string;
    cbu: string;
    /** Si la cuenta ya existe (mismo CBU): se reutiliza y no se cambia el saldo inicial. */
    existingId: string | null;
    currency: 'ARS';
    /** Saldo del resumen al cierre. */
    bankBalance: string;
    /** Saldo inicial que se va a cargar (null si la cuenta ya existe). */
    initialBalance: string | null;
    /** Saldo que va a dar Monetro al terminar: tiene que coincidir con el del banco. Null si la cuenta ya existe. */
    finalBalance: string | null;
  };
  movements: AccountImportMovement[];
  fixedDeposits: AccountImportFixedDeposit[];
  counts: {
    movementsToCreate: number;
    movementsSkipped: number;
    fixedDepositsToCreate: number;
    fixedDepositsSkipped: number;
  };
}

export const ACCOUNT_IMPORT_STATUSES = ['confirmed', 'pending_review'] as const;
export type AccountImportStatus = (typeof ACCOUNT_IMPORT_STATUSES)[number];

export interface AccountImportResult {
  accountId: string;
  accountCreated: boolean;
  movementsCreated: number;
  fixedDepositsCreated: number;
}
