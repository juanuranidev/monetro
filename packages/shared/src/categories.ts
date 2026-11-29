import { z } from 'zod';

export const categoryInputSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, 'Ingresá un nombre')
    .max(60, 'El nombre puede tener hasta 60 caracteres'),
});
export type CategoryInput = z.input<typeof categoryInputSchema>;

export interface Category {
  id: string;
  name: string;
}
