import { z } from 'zod';

/** Catálogos fijos: viven en código, no en la base. */
export const CURRENCIES = ['ARS', 'USD'] as const;
export const currencySchema = z.enum(CURRENCIES, 'Elegí una moneda');
export type Currency = z.infer<typeof currencySchema>;

export const CARD_BRANDS = ['visa', 'mastercard', 'amex', 'cabal', 'naranja'] as const;
export const cardBrandSchema = z.enum(CARD_BRANDS, 'Elegí una marca');
export type CardBrand = z.infer<typeof cardBrandSchema>;

export const CARD_LEVELS = [
  'classic',
  'gold',
  'platinum',
  'signature',
  'black',
  'infinite',
] as const;
export const cardLevelSchema = z.enum(CARD_LEVELS, 'Elegí un nivel');
export type CardLevel = z.infer<typeof cardLevelSchema>;

export const LABELS = {
  currency: { ARS: 'Pesos', USD: 'Dólares' },
  cardBrand: {
    visa: 'Visa',
    mastercard: 'Mastercard',
    amex: 'American Express',
    cabal: 'Cabal',
    naranja: 'Naranja X',
  },
  cardLevel: {
    classic: 'Classic',
    gold: 'Gold',
    platinum: 'Platinum',
    signature: 'Signature',
    black: 'Black',
    infinite: 'Infinite',
  },
  transactionType: { income: 'Ingreso', expense: 'Gasto' },
  transactionStatus: { confirmed: 'Confirmada', pending_review: 'Pendiente' },
  transactionSource: { manual: 'Manual', email: 'Mail' },
} as const;

/** Categorías que recibe cada usuario al registrarse. */
export const DEFAULT_CATEGORIES = [
  'Supermercado',
  'Restaurantes',
  'Transporte',
  'Servicios',
  'Salud',
  'Entretenimiento',
  'Educación',
  'Ropa',
  'Viajes',
  'Tecnología',
  'Mascotas',
  'Regalos',
  'Sueldo',
  'Otros ingresos',
] as const;
