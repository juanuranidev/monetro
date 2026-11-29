import { z } from 'zod';
import { type Currency, currencySchema } from './catalogs.js';
import { positiveAmountSchema } from './money.js';
import { type TransactionType, transactionTypeSchema } from './transaction-type.js';

export const TRANSACTION_STATUSES = ['confirmed', 'pending_review'] as const;
export const transactionStatusSchema = z.enum(TRANSACTION_STATUSES);
export type TransactionStatus = z.infer<typeof transactionStatusSchema>;

export const TRANSACTION_SOURCES = ['manual', 'email'] as const;
export type TransactionSource = (typeof TRANSACTION_SOURCES)[number];

const transactionFields = {
  type: transactionTypeSchema,
  /** Siempre positivo: el tipo dice si suma o resta. */
  amount: positiveAmountSchema,
  /** Sin tarjeta, tiene que ser la moneda de la cuenta. */
  currency: currencySchema,
  description: z.string().trim().min(1, 'Ingresá una descripción').max(200),
  occurredAt: z.iso.datetime({ offset: true, error: 'Ingresá una fecha válida' }),
  accountId: z.uuid('Elegí una cuenta'),
  creditCardId: z.uuid().nullable(),
  categoryId: z.uuid().nullable(),
  excludeFromStats: z.boolean(),
};

export const createTransactionSchema = z.object({
  ...transactionFields,
  creditCardId: transactionFields.creditCardId.default(null),
  categoryId: transactionFields.categoryId.default(null),
  excludeFromStats: transactionFields.excludeFromStats.default(false),
});
export type CreateTransactionInput = z.input<typeof createTransactionSchema>;

export const updateTransactionSchema = z
  .object({ ...transactionFields, status: transactionStatusSchema })
  .partial();
export type UpdateTransactionInput = z.input<typeof updateTransactionSchema>;

export const listTransactionsQuerySchema = z.object({
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  accountId: z.uuid().optional(),
  status: transactionStatusSchema.optional(),
});
export type ListTransactionsQuery = z.input<typeof listTransactionsQuerySchema>;

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: string;
  currency: Currency;
  description: string;
  occurredAt: string;
  accountId: string;
  creditCardId: string | null;
  categoryId: string | null;
  status: TransactionStatus;
  source: TransactionSource;
  excludeFromStats: boolean;
}
