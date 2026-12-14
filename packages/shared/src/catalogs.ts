import { z } from 'zod';

/** Catálogos fijos: viven en código, no en la base. */
export const CURRENCIES = ['ARS', 'USD'] as const;
export const currencySchema = z.enum(CURRENCIES, 'Elegí una moneda');
export type Currency = z.infer<typeof currencySchema>;

/** Monedas en las que se puede ver el equivalente de los totales. Hoy solo dólares; para sumar otra, agregarla acá y darle cotización. */
export const EQUIVALENT_CURRENCIES = ['USD'] as const;
export type EquivalentCurrency = (typeof EQUIVALENT_CURRENCIES)[number];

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
  transactionSource: {
    manual: 'Manual',
    email: 'Mail',
    adjustment: 'Ajuste de saldo',
    statement: 'Resumen de tarjeta',
    mercadopago: 'Mercado Pago',
  },
} as const;

/** Categorías que recibe cada usuario al registrarse. */
export const DEFAULT_CATEGORIES = [
  { name: 'Supermercado', emoji: '🛒', icon: 'cart' },
  { name: 'Restaurantes', emoji: '🍽️', icon: 'food' },
  { name: 'Transporte', emoji: '🚌', icon: 'bus' },
  { name: 'Servicios', emoji: '💡', icon: 'bulb' },
  { name: 'Salud', emoji: '🩺', icon: 'stethoscope' },
  { name: 'Entretenimiento', emoji: '🍿', icon: 'movie' },
  { name: 'Educación', emoji: '📚', icon: 'book' },
  { name: 'Ropa', emoji: '👕', icon: 'shirt' },
  { name: 'Viajes', emoji: '✈️', icon: 'plane' },
  { name: 'Tecnología', emoji: '💻', icon: 'laptop' },
  { name: 'Mascotas', emoji: '🐕', icon: 'paw' },
  { name: 'Regalos', emoji: '🎁', icon: 'gift' },
  { name: 'Salario', emoji: '💵', icon: 'wallet' },
  { name: 'Aguinaldo', emoji: '🎄', icon: 'coins' },
  { name: 'Otros ingresos', emoji: '💰', icon: 'coins' },
  { name: 'Tarjeta', emoji: '💳', icon: 'credit-card' },
  { name: 'Alquiler', emoji: '🏠', icon: 'home' },
  { name: 'Luz', emoji: '💡', icon: 'bulb' },
  { name: 'Agua', emoji: '🚰', icon: 'droplet' },
  { name: 'Gas', emoji: '🔥', icon: 'flame' },
  { name: 'Internet', emoji: '🌐', icon: 'world' },
  { name: 'Expensas', emoji: '🏢', icon: 'home' },
  { name: 'Cine', emoji: '🎬', icon: 'movie' },
  { name: 'Gimnasio', emoji: '🏋️', icon: 'barbell' },
  { name: 'Kiosco', emoji: '🏪', icon: 'store' },
] as const;

/** Un emoji (puede tener modificadores, por eso el margen de largo). */
export const emojiSchema = z.string().trim().min(1, 'Elegí un emoji').max(16);
