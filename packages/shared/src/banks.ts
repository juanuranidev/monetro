import { z } from 'zod';
import { emojiSchema } from './catalogs.js';

/**
 * Bancos. El catálogo se carga en la base al arrancar (seed): Santander está disponible, Mercado Pago
 * también (sin plantilla de mail: se conecta con su API) y Galicia está próximamente. Cada cuenta de banco sale de ahí o de un banco propio que crea el usuario.
 *
 * `status`: disponible (hay plantilla para procesar), proximamente (en el catálogo, sin plantilla)
 * y propio (creado por el usuario, sin plantilla).
 * `mailImport` / `fixedDepositImport`: qué sabemos procesar de ese banco ahora mismo.
 */
export const BANK_STATUSES = ['disponible', 'proximamente', 'propio'] as const;
export type BankStatus = (typeof BANK_STATUSES)[number];

export interface BankCatalogEntry {
  slug: string;
  name: string;
  emoji: string;
  status: Exclude<BankStatus, 'propio'>;
  mailImport: boolean;
  fixedDepositImport: boolean;
}

export const BANK_CATALOG: readonly BankCatalogEntry[] = [
  {
    slug: 'santander',
    name: 'Banco Santander',
    emoji: '🔴',
    status: 'disponible',
    mailImport: true,
    fixedDepositImport: true,
  },
  {
    slug: 'mercadopago',
    name: 'Mercado Pago',
    emoji: '💙',
    status: 'disponible',
    mailImport: false,
    fixedDepositImport: false,
  },
  {
    slug: 'galicia',
    name: 'Banco Galicia',
    emoji: '🟠',
    status: 'proximamente',
    mailImport: false,
    fixedDepositImport: false,
  },
];

export const createBankSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Ingresá un nombre')
    .max(80, 'El nombre puede tener hasta 80 caracteres'),
  emoji: emojiSchema.default('🏦'),
});
export type CreateBankInput = z.input<typeof createBankSchema>;

export interface Bank {
  id: string;
  slug: string | null;
  name: string;
  emoji: string;
  status: BankStatus;
  mailImport: boolean;
  fixedDepositImport: boolean;
}
