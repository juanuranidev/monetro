import { Decimal } from 'decimal.js';

/** Una línea del reporte de cuenta de Mercado Pago (Account Money / Settlement). Montos con signo. */
export interface SettlementRow {
  /** Clave de deduplicación: SOURCE_ID + TRANSACTION_TYPE (un mismo id puede tener un cobro y un retiro). */
  key: string;
  sourceId: string;
  transactionType: string;
  paymentMethod: string;
  /** Positivo = entra al saldo de Mercado Pago, negativo = sale. */
  amount: number;
  date: Date;
}

/** Quién cobra y quién paga un pago, sacado del detalle del pago. */
export interface PaymentParties {
  collectorId: string | null;
  payerId: string | null;
}

export const DEFAULT_DESCRIPTION = 'Movimiento de Mercado Pago';
const DESCRIPTION_MAX = 200;

export type SettlementClassification =
  | {
      action: 'import';
      type: 'income' | 'expense';
      /** Carga de saldo propia (banco → Mercado Pago): cuenta en el saldo, no es ingreso real. */
      excludeFromStats: boolean;
      amount: string;
      description: string;
      occurredAt: Date;
    }
  | { action: 'ignore'; reason: string };

/** Lee el CSV del reporte (separado por ";", encabezado en la primera línea). */
export function parseSettlementCsv(csv: string): SettlementRow[] {
  const lines = csv.split(/\r?\n/).filter((l) => l.trim() !== '');
  if (lines.length < 2) return [];
  const header = lines[0]!.split(';');
  const col = (name: string) => header.indexOf(name);
  const iSource = col('SOURCE_ID');
  const iMethod = col('PAYMENT_METHOD_TYPE');
  const iType = col('TRANSACTION_TYPE');
  const iAmount = col('TRANSACTION_AMOUNT');
  const iDate = col('TRANSACTION_DATE');
  if ([iSource, iType, iAmount, iDate].some((i) => i < 0)) {
    throw new Error('El reporte no tiene las columnas esperadas');
  }

  const rows: SettlementRow[] = [];
  for (const line of lines.slice(1)) {
    const f = line.split(';');
    const sourceId = (f[iSource] ?? '').trim();
    const transactionType = (f[iType] ?? '').trim();
    if (!sourceId || !transactionType) continue;
    rows.push({
      key: `${sourceId}:${transactionType}`,
      sourceId,
      transactionType,
      paymentMethod: iMethod >= 0 ? (f[iMethod] ?? '').trim() : '',
      amount: Number(f[iAmount]),
      date: new Date(f[iDate] ?? ''),
    });
  }
  return rows;
}

const TYPE_LABEL: Record<string, string> = {
  SETTLEMENT: 'Movimiento',
  PAYOUTS: 'Pago o transferencia',
};
const METHOD_LABEL: Record<string, string> = {
  bank_transfer: 'transferencia bancaria',
  available_money: 'saldo de Mercado Pago',
  digital_currency: 'dinero digital',
};

function describe(row: SettlementRow): string {
  const type = TYPE_LABEL[row.transactionType] ?? 'Movimiento';
  const method = METHOD_LABEL[row.paymentMethod];
  return (method ? `${type} por ${method}` : type).slice(0, DESCRIPTION_MAX);
}

/**
 * Decide qué hace Monetro con una línea del reporte. Función pura.
 * `parties` solo se pide para ingresos por transferencia bancaria: ahí hace falta saber si la plata
 * es para la persona (si no, se ignora).
 */
export function classifySettlementRow(
  row: SettlementRow,
  myId: string,
  parties: PaymentParties | null,
): SettlementClassification {
  if (!Number.isFinite(row.amount) || row.amount === 0) {
    return { action: 'ignore', reason: 'Monto inválido' };
  }
  const base = {
    action: 'import' as const,
    amount: new Decimal(Math.abs(row.amount)).toFixed(4),
    description: describe(row),
    occurredAt: row.date,
  };

  if (row.amount < 0) return { ...base, type: 'expense', excludeFromStats: false };

  if (row.paymentMethod === 'bank_transfer' && parties) {
    // Un ingreso por transferencia cuenta en estadísticas por defecto. Si es la pata de una transferencia
    // entre cuentas propias (carga de saldo desde tu banco), se excluye al vincularla con esa pata.
    if (parties.collectorId === myId) return { ...base, type: 'income', excludeFromStats: false };
    return { action: 'ignore', reason: 'Transferencia que no es para vos' };
  }
  return { ...base, type: 'income', excludeFromStats: false };
}

/** Ingresos por transferencia bancaria: hace falta el detalle del pago para clasificarlos. */
export const needsParties = (row: SettlementRow) =>
  row.amount > 0 && row.paymentMethod === 'bank_transfer';
