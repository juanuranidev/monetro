import type { Currency, TransactionType } from '@monetro/shared';

/** Mail ya decodificado, con lo que necesita una plantilla. */
export interface IncomingMail {
  messageId: string;
  from: string;
  subject: string;
  date: Date;
  text: string;
  html: string;
}

export interface ParsedTransaction {
  type: TransactionType;
  /** String decimal con punto ("1234.56"). */
  amount: string;
  currency: Currency;
  description: string;
  occurredAt: Date;
  /** Si el aviso es de una tarjeta, sus últimos 4 números para encontrarla. */
  cardLastFour: string | null;
  /** Si es una transferencia, el CBU de destino: si es de una cuenta propia, es transferencia entre cuentas. */
  destinationCbu?: string | null;
}

/**
 * Adaptador de un banco: una carpeta por banco con su plantilla, fixtures `.eml` y tests.
 * `parse` devuelve null si el mail es del banco pero no es un aviso de movimiento.
 */
export interface BankParser {
  id: string;
  /** Slug del banco en el catálogo (`banks`). Solo se procesan mails de bancos que importan mails. */
  bankSlug: string;
  /** Remitentes de los avisos; se usan para filtrar la búsqueda IMAP. */
  senders: string[];
  canParse(mail: IncomingMail): boolean;
  parse(mail: IncomingMail): ParsedTransaction | null;
}

export const BANK_PARSERS = Symbol('BANK_PARSERS');
