import { z } from 'zod';
import { type Currency } from './catalogs.js';
import { amountSchema, positiveAmountSchema } from './money.js';
import { createAccountSchema } from './accounts.js';

/** Plazos fijos: colocados desde una cuenta bancaria, con su movimiento de salida y, al cobrar, el de entrada. */

const dateSchema = z.iso.date({ error: 'Ingresá una fecha válida' });

/** TNA en porcentaje anual, por ejemplo "25" o "25.5". */
export const tnaSchema = z
  .string()
  .trim()
  .regex(/^\d{1,3}(\.\d{1,4})?$/, 'Ingresá una TNA válida, por ejemplo 25')
  .refine((v) => /[1-9]/.test(v), 'La TNA tiene que ser mayor a 0');

/** Campos del plazo fijo sin la cuenta: también los usa el alta de cuenta con plazo fijo. */
const fixedDepositDraftObject = z.object({
  label: z.string().trim().max(80).nullable().default(null),
  principal: positiveAmountSchema,
  tna: tnaSchema,
  startDate: dateSchema,
  maturityDate: dateSchema,
});

/** El vencimiento tiene que ser posterior al inicio. Zod 4 no deja hacer `.omit()` sobre un refine: por eso se aplica a cada schema. */
const maturityAfterStart = {
  check: (d: { startDate: string; maturityDate: string }) => d.maturityDate > d.startDate,
  error: {
    message: 'El vencimiento tiene que ser posterior a la fecha de inicio',
    path: ['maturityDate'],
  },
};

export const createFixedDepositSchema = fixedDepositDraftObject
  .extend({
    /** Cuenta bancaria de origen. Su moneda es la del plazo fijo. */
    accountId: z.uuid('Elegí una cuenta'),
  })
  .refine(maturityAfterStart.check, maturityAfterStart.error);
export type CreateFixedDepositInput = z.input<typeof createFixedDepositSchema>;

/** Alta de cuenta con un plazo fijo opcional, que se crea junto con ella: el plazo sale de la cuenta nueva. */
export const createAccountWithFixedDepositSchema = createAccountSchema.extend({
  fixedDeposit: fixedDepositDraftObject
    .refine(maturityAfterStart.check, maturityAfterStart.error)
    .nullable()
    .default(null),
});
export type CreateAccountWithFixedDepositInput = z.input<
  typeof createAccountWithFixedDepositSchema
>;

/**
 * Cobro (al vencer o con rescate anticipado): la ganancia real que informó el banco. Puede ser 0.
 * Entran dos movimientos: el capital (fuera de estadísticas) y la ganancia (cuenta en estadísticas).
 */
export const settleFixedDepositSchema = z.object({
  earnings: amountSchema,
  date: dateSchema.optional(),
});
export type SettleFixedDepositInput = z.input<typeof settleFixedDepositSchema>;

/** Campos del formulario de importación, junto con el archivo. */
export const fixedDepositImportFieldsSchema = z.object({
  /** El banco sale de esta cuenta: solo se importa si ese banco tiene plantilla de plazos fijos. */
  accountId: z.uuid('Elegí la cuenta de origen'),
});

export const FIXED_DEPOSIT_STATUSES = ['vigente', 'vencido', 'cobrado'] as const;
export type FixedDepositStatus = (typeof FIXED_DEPOSIT_STATUSES)[number];

export interface FixedDeposit {
  id: string;
  accountId: string;
  accountName: string;
  accountEmoji: string;
  /** Banco de la cuenta de origen. Null si la cuenta no tiene banco. */
  bankId: string | null;
  bankName: string | null;
  bankEmoji: string | null;
  currency: Currency;
  label: string | null;
  principal: string;
  tna: string;
  startDate: string;
  maturityDate: string;
  /** vigente: no venció. vencido: venció y no se cobró. cobrado: ya entró el capital e intereses. */
  status: FixedDepositStatus;
  /** Intereses devengados a hoy (o total, si ya venció o se cobró). */
  interest: string;
  /**
   * Valor actual: capital + intereses devengados, o solo el capital si la persona apagó
   * `includeAccruedInterest`. Cero cuando ya se cobró.
   */
  value: string;
  settledAmount: string | null;
  settledAt: string | null;
  createdAt: string;
}

export interface FixedDepositImportRow {
  line: number;
  principal: string;
  tna: string;
  startDate: string;
  maturityDate: string;
  /** Ya cargado antes: no se vuelve a crear. */
  duplicate: boolean;
}

export interface FixedDepositImportPreview {
  rows: FixedDepositImportRow[];
  /** Si hay errores, no se crea nada. */
  errors: { line: number; message: string }[];
}

const DAY_MS = 86_400_000;

/** Días corridos entre dos fechas YYYY-MM-DD (calendario, sin zona horaria). */
export const daysBetweenDates = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** Hoy en Argentina, como YYYY-MM-DD. */
export const todayInBuenosAires = (now: Date = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);

/** Lo que vuelve a la cuenta cuando vence un plazo fijo vigente: capital más todo el interés. */
export interface FixedDepositMaturity {
  label: string | null;
  accountId: string;
  currency: Currency;
  maturityDate: string;
  amount: string;
}
