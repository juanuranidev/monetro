import type { Currency } from './catalogs.js';
import type { TransactionType } from './transaction-type.js';

/** Qué hace la carga de un resumen con cada movimiento de la tarjeta. */
export type StatementOperationKind = 'add' | 'update' | 'keep' | 'missing';

/** Una línea del resumen, ya leída: `occurredAt` es AAAA-MM-DD (día del consumo en Buenos Aires). */
export interface StatementLine {
  type: TransactionType;
  /** String decimal positivo. */
  amount: string;
  currency: Currency;
  description: string;
  occurredAt: string;
}

/** Cómo está hoy en Monetro el movimiento que corresponde a una línea (o que falta en el resumen). */
export interface StatementCurrent {
  description: string;
  amount: string;
  currency: Currency;
  day: string;
}

export interface StatementOperation {
  kind: StatementOperationKind;
  /** Lo que dice el resumen (vacío para `missing`). */
  line: StatementLine | null;
  /** Movimiento de Monetro al que corresponde (vacío para `add`). */
  transactionId: string | null;
  /** Estado actual en Monetro (vacío para `add`). */
  current: StatementCurrent | null;
  /** Qué cambia, en palabras: "monto", "fecha", "descripción". Vacío si no cambia nada. */
  changes: string[];
  /** Si `missing` ya está marcado como pendiente de revisión. */
  alreadyPending: boolean;
}

export interface StatementPayment {
  amount: string;
  occurredAt: string;
  /** Si ya hay un pago igual en la cuenta: no se crea otro. */
  exists: boolean;
}

export interface StatementPreview {
  card: { id: string; name: string; lastFour: string; brand: string };
  statement: {
    closingDate: string;
    dueDate: string;
    /** Total de consumos del resumen en pesos (la fila "Total de..."). */
    cardTotalPesos: string;
    /** Suma de las líneas leídas en pesos. Tiene que coincidir con `cardTotalPesos`. */
    readTotalPesos: string;
    totalPayable: string;
  };
  /** Advertencias: datos de la tarjeta que no coinciden, montos que no cierran, moneda no soportada. */
  warnings: string[];
  /** Falso si los datos de la tarjeta no coinciden: no se aplica nada. */
  canApply: boolean;
  payments: StatementPayment[];
  operations: StatementOperation[];
  /** Período elegido para importar (AAAA-MM-DD, inclusivo). Null en un límite: sin límite de ese lado. */
  range: { from: string | null; to: string | null };
  /** Consumos y pagos del resumen que quedan fuera del período: no se agregan ni se marcan. */
  outOfRange: number;
}

export interface ApplyStatementResult {
  added: number;
  updated: number;
  markedPending: number;
  deleted: number;
  payments: number;
  closingDay: number;
  dueDay: number;
}
