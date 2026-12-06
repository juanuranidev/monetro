import { z } from 'zod';
import { commaToPoint } from './money.js';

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
    .transform(commaToPoint)
    .pipe(
      z
        .string()
        .regex(/^-?\d{1,16}(\.\d{1,4})?$/, 'Ingresá un saldo válido, con hasta 4 decimales'),
    ),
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

export const mercadoPagoPaymentsQuerySchema = z.object({
  /** Líneas por página: 20 por defecto, 100 como máximo. */
  limit: z.coerce.number().int().min(1).max(100).default(20),
  /** Cuántas líneas saltear (más nuevas primero). */
  offset: z.coerce.number().int().min(0).default(0),
});
export type MercadoPagoPaymentsQuery = z.output<typeof mercadoPagoPaymentsQuerySchema>;

/** Desconectar: con `deleteAccount=true` también se borra la cuenta y el historial de pagos. */
export const mercadoPagoDisconnectQuerySchema = z.object({
  deleteAccount: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
});
export type MercadoPagoDisconnectQuery = z.output<typeof mercadoPagoDisconnectQuerySchema>;

/** Una página del historial de pagos, con el total para armar el paginado. */
export interface MercadoPagoPaymentsPage {
  items: MercadoPagoPayment[];
  /** Cantidad de líneas del historial, sin paginar. */
  total: number;
  limit: number;
  offset: number;
}

/** Una línea procesada del reporte de Mercado Pago. Sin datos del pagador ni tokens. */
export interface MercadoPagoPayment {
  id: string;
  status: 'imported' | 'ignored' | 'failed';
  /** Por qué se ignoró o falló; en las importadas, null. */
  detail: string | null;
  /** Cuándo se procesó la línea (ISO). */
  createdAt: string;
  /** Movimiento creado a partir de la línea, si existe. */
  transactionId: string | null;
}
