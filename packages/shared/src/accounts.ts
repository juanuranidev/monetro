import { z } from 'zod';
import {
  cardBrandSchema,
  cardLevelSchema,
  currencySchema,
  type Currency,
  emojiSchema,
} from './catalogs.js';
import { amountSchema } from './money.js';

const nameSchema = z
  .string()
  .trim()
  .min(1, 'Ingresá un nombre')
  .max(80, 'El nombre puede tener hasta 80 caracteres');

// Los schemas de edición salen de estos campos sin defaults: con `.partial()` Zod igual aplicaría los defaults y un PATCH pisaría valores.
/** CBU de 22 números. Cada cuenta tiene uno solo, y es único por usuario. */
export const cbuSchema = z
  .string()
  .trim()
  .regex(/^\d{22}$/, 'El CBU tiene 22 números');

/** Alias opcional: un apodo corto que se muestra debajo del nombre. */
export const aliasSchema = z
  .string()
  .trim()
  .max(40, 'El alias puede tener hasta 40 caracteres')
  .nullable()
  .transform((v) => v || null);

const accountFields = {
  name: nameSchema,
  alias: aliasSchema,
  emoji: emojiSchema,
  initialBalance: amountSchema,
  excludeFromStats: z.boolean(),
  cbu: cbuSchema.nullable(),
  bankId: z.uuid().nullable(),
};

export const createAccountSchema = z.object({
  ...accountFields,
  currency: currencySchema,
  alias: accountFields.alias.default(null),
  emoji: emojiSchema.default('🏦'),
  initialBalance: amountSchema.default('0'),
  excludeFromStats: z.boolean().default(false),
  cbu: accountFields.cbu.default(null),
  bankId: accountFields.bankId.default(null),
});
export type CreateAccountInput = z.input<typeof createAccountSchema>;

/** La moneda no se puede cambiar: los movimientos ya están en esa moneda. */
export const updateAccountSchema = z.object(accountFields).partial();
export type UpdateAccountInput = z.input<typeof updateAccountSchema>;

export interface Account {
  id: string;
  name: string;
  /** Apodo opcional, se muestra debajo del nombre. */
  alias: string | null;
  emoji: string;
  currency: Currency;
  initialBalance: string;
  excludeFromStats: boolean;
  cbu: string | null;
  /** Banco del catálogo o propio. Null para cuentas sin banco (efectivo, billeteras). */
  bankId: string | null;
  createdAt: string;
}

const cardFields = {
  accountId: z.uuid('Elegí una cuenta'),
  name: nameSchema,
  brand: cardBrandSchema,
  level: cardLevelSchema,
  lastFour: z
    .string()
    .trim()
    .regex(/^\d{4}$/, 'Ingresá los últimos 4 números')
    .nullable(),
  limit: amountSchema.nullable(),
};

export const createCreditCardSchema = z.object({
  ...cardFields,
  lastFour: cardFields.lastFour.default(null),
  limit: cardFields.limit.default(null),
});
export type CreateCreditCardInput = z.input<typeof createCreditCardSchema>;

export const updateCreditCardSchema = z.object(cardFields).partial();
export type UpdateCreditCardInput = z.input<typeof updateCreditCardSchema>;

export interface CreditCard {
  id: string;
  accountId: string;
  name: string;
  brand: z.infer<typeof cardBrandSchema>;
  level: z.infer<typeof cardLevelSchema>;
  lastFour: string | null;
  limit: string | null;
  /** Día de cierre y de vencimiento del último resumen cargado. Null hasta cargar uno. */
  closingDay: number | null;
  dueDay: number | null;
  createdAt: string;
}

export interface AccountBalance {
  accountId: string;
  balance: string;
}
