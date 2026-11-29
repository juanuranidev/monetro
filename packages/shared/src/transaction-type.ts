import { z } from 'zod';

export const TRANSACTION_TYPES = ['income', 'expense'] as const;
export const transactionTypeSchema = z.enum(TRANSACTION_TYPES, 'Elegí ingreso o gasto');
export type TransactionType = z.infer<typeof transactionTypeSchema>;
