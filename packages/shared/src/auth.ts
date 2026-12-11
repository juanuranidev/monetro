import { z } from 'zod';
import { EQUIVALENT_CURRENCIES } from './catalogs.js';

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email('Ingresá un email válido'));

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Ingresá tu nombre')
    .max(80, 'El nombre puede tener hasta 80 caracteres'),
  email: emailSchema,
  password: z
    .string()
    .min(8, 'La contraseña tiene que tener al menos 8 caracteres')
    .max(128, 'La contraseña puede tener hasta 128 caracteres'),
});
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Ingresá tu contraseña').max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

/** Foto de perfil: se guarda como data URL. El límite se valida en la web y en la API. */
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_PATTERN = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

export const avatarSchema = z
  .string()
  .regex(AVATAR_PATTERN, 'La foto tiene que ser PNG, JPG o WebP')
  .refine((dataUrl) => {
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const padding = b64.endsWith('==') ? 2 : b64.endsWith('=') ? 1 : 0;
    return (b64.length * 3) / 4 - padding <= AVATAR_MAX_BYTES;
  }, 'La foto pesa más de 2 MB');

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'Ingresá tu nombre')
      .max(80, 'El nombre puede tener hasta 80 caracteres'),
    avatar: avatarSchema.nullable(),
  })
  .partial();
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  /** Data URL de la foto, o null si no tiene. */
  avatar: string | null;
}

/** Qué hacer con los movimientos que llegan por mail. */
export const IMPORT_MODES = ['pending_review', 'confirmed'] as const;
/**
 * Cómo se muestra la fecha de los movimientos. Siempre día, mes y año, en ese orden.
 * El valor es el patrón mismo: "dd" día, "mm" mes en número, "mmm" mes abreviado, "yyyy" año.
 */
export const DATE_FORMATS = [
  'dd mmm yyyy',
  'dd/mm/yyyy',
  'dd-mm-yyyy',
  'dd.mm.yyyy',
  'dd mm yyyy',
] as const;
export type DateFormat = (typeof DATE_FORMATS)[number];

/** Qué hace Monetro con los pares de movimientos que parecen una transferencia entre cuentas propias. */
export const TRANSFER_MATCH_MODES = ['off', 'suggest', 'auto'] as const;
export type TransferMatchMode = (typeof TRANSFER_MATCH_MODES)[number];

/** Palabras que, por defecto, marcan una descripción como transferencia (sin mayúsculas ni tildes). */
export const DEFAULT_TRANSFER_KEYWORDS = [
  'transferencia',
  'envio de dinero',
  'transf recibida',
  'debin',
] as const;

export const userSettingsSchema = z.object({
  importMode: z.enum(IMPORT_MODES),
  /** Muestra debajo de cada monto en pesos su equivalente en dólares (cotización del día). */
  showUsdEquivalent: z.boolean(),
  dateFormat: z.enum(DATE_FORMATS),
  /** Muestra la descripción completa en la lista (varias líneas) en vez de recortarla en una. */
  fullDescriptions: z.boolean(),
  /**
   * Largo máximo de la descripción en la lista, en caracteres (se corta con "…"; el texto completo
   * queda en el tooltip). Null: automático, una línea según el ancho. No aplica si `fullDescriptions`.
   */
  descriptionMaxChars: z.number().int().min(10).max(500).nullable(),
  /**
   * Al asignar categoría a una pata de una transferencia entre cuentas propias, la misma categoría
   * se aplica también a la otra pata (aunque ya tuviera otra).
   */
  propagateTransferCategory: z.boolean(),
  /**
   * El valor de los plazos fijos (y los totales de capital que los suman) incluye el interés ganado
   * y todavía no cobrado. Apagada, cada plazo vale su capital colocado.
   */
  includeAccruedInterest: z.boolean(),
  /** Moneda del equivalente en las cards de totales de Cuentas. Null: sin equivalente. No confundir con `showUsdEquivalent` (debajo de cada movimiento). */
  equivalentCurrency: z.enum(EQUIVALENT_CURRENCIES).nullable(),
  /**
   * Emparejado de transferencias: "off" no hace nada, "suggest" propone los pares para confirmar y
   * "auto" vincula solo cuando hay un único par posible. Monto, moneda y tipo opuesto siempre cuentan.
   */
  transferMatchMode: z.enum(TRANSFER_MATCH_MODES),
  /** Diferencia máxima de días entre las dos patas (0: el mismo día). */
  transferMatchDays: z.number().int().min(0).max(3),
  /** Exige que las dos descripciones contengan alguna de `transferMatchKeywords`. */
  transferMatchDescription: z.boolean(),
  transferMatchKeywords: z.array(z.string().trim().min(2).max(40)).min(1).max(20),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

/** PATCH: sin `.default()`, así lo que no se envía no se pisa. */
export const updateUserSettingsSchema = userSettingsSchema.partial();
export type UpdateUserSettingsInput = z.infer<typeof updateUserSettingsSchema>;

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}
