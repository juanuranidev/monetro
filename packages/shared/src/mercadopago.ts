import { z } from 'zod';

/** Access Token de producción de una app de Mercado Pago propia (cuenta de Argentina). */
export const connectMercadoPagoSchema = z.object({
  accessToken: z
    .string()
    .trim()
    .regex(/^APP_USR-/, 'El token empieza con APP_USR-'),
  /** Saldo actual de Mercado Pago que escribe la persona; puede ser negativo o cero. */
  currentBalance: z
    .string()
    .trim()
    .regex(/^-?\d{1,16}(\.\d{1,4})?$/, 'Ingresá un saldo válido, con hasta 4 decimales'),
});
export type ConnectMercadoPagoInput = z.input<typeof connectMercadoPagoSchema>;

export interface MercadoPagoConnection {
  id: string;
  accountId: string;
  enabled: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
}
