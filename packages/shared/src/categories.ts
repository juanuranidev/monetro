import { z } from 'zod';
import { emojiSchema } from './catalogs.js';

const categoryFields = {
  name: z
    .string()
    .trim()
    .min(1, 'Ingresá un nombre')
    .max(60, 'El nombre puede tener hasta 60 caracteres'),
  emoji: emojiSchema,
};

export const categoryInputSchema = z.object({
  ...categoryFields,
  emoji: emojiSchema.default('🏷️'),
});
export type CategoryInput = z.input<typeof categoryInputSchema>;

export const updateCategorySchema = z.object(categoryFields).partial();
export type UpdateCategoryInput = z.input<typeof updateCategorySchema>;

export interface Category {
  id: string;
  name: string;
  emoji: string;
  /** ISO. */
  createdAt: string;
}

/** Uso de una categoría: cantidad de movimientos, último uso y reglas que la asignan. */
export interface CategoryUsage {
  categoryId: string;
  movements: number;
  /** ISO del último movimiento, o null si no tiene. */
  lastUsedAt: string | null;
  rules: { id: string; name: string }[];
}
