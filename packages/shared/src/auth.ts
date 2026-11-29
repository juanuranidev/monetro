import { z } from 'zod';

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('Ingresá un email válido'));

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

export interface UserProfile {
  id: string;
  name: string;
  email: string;
}

/** Qué hacer con los movimientos que llegan por mail. */
export const IMPORT_MODES = ['pending_review', 'confirmed'] as const;
export const userSettingsSchema = z.object({ importMode: z.enum(IMPORT_MODES) });
export type UserSettings = z.infer<typeof userSettingsSchema>;

export interface AuthResponse {
  accessToken: string;
  user: UserProfile;
}
