import type { CardBrand, CardLevel, Currency } from './catalogs.js';
import type { TransactionType } from './transaction-type.js';

/**
 * Importación de una cuenta desde los archivos del banco: el resumen en PDF (obligatorio) y el Excel
 * de movimientos (opcional). Nada se crea hasta confirmar; la vista previa es lo que se va a crear.
 */

export interface AccountImportMovement {
  /** Posición en el Excel: identifica la fila al elegir cuáles se importan. */
  index: number;
  /** AAAA-MM-DD. */
  date: string;
  description: string;
  type: TransactionType;
  /** Positivo: el tipo dice si suma o resta. */
  amount: string;
  /** Ya hay un movimiento igual en la cuenta (fecha, monto y descripción). */
  duplicate: boolean;
  /** Es el movimiento de un plazo fijo que ya se crea desde la tabla de plazos: no se crea dos veces. */
  coveredByFixedDeposit: boolean;
  /** Si se puede elegir importarlo. Los cubiertos por un plazo fijo no, ni los fuera del período. */
  selectable: boolean;
  /** Cae fuera del período elegido: no se importa y no se puede elegir. */
  outOfRange: boolean;
  /** Si se importa al confirmar. */
  selected: boolean;
}

export interface AccountImportFixedDeposit {
  startDate: string;
  maturityDate: string;
  principal: string;
  tna: string;
  /** Número de plazo fijo que trae el resumen. */
  number: string;
  duplicate: boolean;
  /** Empieza fuera del período elegido: no se crea. */
  outOfRange: boolean;
}

export interface AccountImportCardConsumption {
  date: string;
  description: string;
  amount: string;
  currency: Currency;
}

/** Tarjeta que trae el resumen. Se busca por últimos 4; si no existe se crea en la cuenta importada. */
export interface AccountImportCard {
  lastFour: string;
  brand: CardBrand;
  level: CardLevel;
  limit: string | null;
  /** Ya existe una tarjeta con esos últimos 4: no se crea ni se cargan sus consumos. */
  existingId: string | null;
  /** Consumos del mes que se cargan con la tarjeta nueva (vacío si ya existía). */
  consumptions: AccountImportCardConsumption[];
}

/** Cuenta de Santander en pesos a la que se puede asignar la importación cuando el CBU no coincide. */
export interface AccountImportCandidate {
  id: string;
  name: string;
  cbu: string | null;
}

export interface AccountImportPreview {
  bank: { id: string; name: string };
  account: {
    name: string;
    cbu: string;
    /** Cuenta donde se carga: la del mismo CBU o la elegida. Null si se crea una cuenta nueva. */
    existingId: string | null;
    /** Si la cuenta se reutiliza porque el CBU coincide. */
    matchedByCbu: boolean;
    /** Cuentas de Santander en pesos a las que se puede asignar, si el CBU no coincide con ninguna. */
    candidates: AccountImportCandidate[];
    currency: 'ARS';
    /** Saldo del resumen al cierre. */
    bankBalance: string;
    /** Saldo inicial que se va a cargar (null si la cuenta ya existe). */
    initialBalance: string | null;
    /** Saldo que va a dar Monetro con los movimientos seleccionados (null si la cuenta ya existe). */
    finalBalance: string | null;
  };
  /** Período elegido para importar (AAAA-MM-DD, inclusivo). Null en un límite: sin límite de ese lado. */
  range: { from: string | null; to: string | null };
  movements: AccountImportMovement[];
  fixedDeposits: AccountImportFixedDeposit[];
  cards: AccountImportCard[];
  counts: {
    movementsToCreate: number;
    movementsSkipped: number;
    fixedDepositsToCreate: number;
    fixedDepositsSkipped: number;
    /** Movimientos, plazos y consumos que quedan fuera del período elegido. */
    outOfRange: number;
  };
}

export const ACCOUNT_IMPORT_STATUSES = ['confirmed', 'pending_review'] as const;
export type AccountImportStatus = (typeof ACCOUNT_IMPORT_STATUSES)[number];

export interface AccountImportResult {
  accountId: string;
  accountCreated: boolean;
  movementsCreated: number;
  fixedDepositsCreated: number;
  cardsCreated: number;
}
