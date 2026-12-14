import { z } from 'zod';

/** Una clave por pantalla con tutorial. Se guarda en la base, por usuario. */
export const TUTORIAL_KEYS = [
  'dashboard',
  'movimientos',
  'cuentas',
  'cuenta',
  'tarjetas',
  'plazos-fijos',
  'gastos-recurrentes',
  'categorias',
  'reglas',
  'herramientas',
  'interes-compuesto',
  'proyeccion-de-caja',
  'configuracion',
  'santander',
] as const;
export const tutorialKeySchema = z.enum(TUTORIAL_KEYS);
export type TutorialKey = z.infer<typeof tutorialKeySchema>;

export const markTutorialsSeenSchema = z.object({
  keys: z.array(tutorialKeySchema).min(1).max(TUTORIAL_KEYS.length),
});
export type MarkTutorialsSeenInput = z.infer<typeof markTutorialsSeenSchema>;

export interface TutorialsState {
  /** Tutoriales que el usuario ya vio (o salteó). */
  seen: TutorialKey[];
}
