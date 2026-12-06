import { z } from 'zod';
import { emailSchema } from './auth.js';

export const connectMailboxSchema = z.object({
  email: emailSchema,
  // Google la muestra en 4 grupos de 4 letras; se aceptan con o sin espacios.
  appPassword: z
    .string()
    .transform((s) => s.replace(/\s+/g, ''))
    .pipe(z.string().regex(/^[a-z]{16}$/i, 'La contraseña de aplicación tiene 16 letras')),
  /** Opcional: sin cuenta, los avisos sin tarjeta quedan pendientes de asignar en el historial. */
  defaultAccountId: z.uuid('Elegí una cuenta').nullish(),
});
export type ConnectMailboxInput = z.input<typeof connectMailboxSchema>;

export const updateMailboxSchema = z
  .object({ defaultAccountId: z.uuid('Elegí una cuenta').nullable(), enabled: z.boolean() })
  .partial();
export type UpdateMailboxInput = z.input<typeof updateMailboxSchema>;

export interface Mailbox {
  id: string;
  email: string;
  /** Cuenta donde van los débitos. Null: esos avisos quedan pendientes de asignar. */
  defaultAccountId: string | null;
  enabled: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
  createdAt: string;
}

/**
 * `pending_assignment`: el aviso se leyó pero no tiene dónde ir (un consumo con tarjeta que no está
 * cargada, o un débito sin cuenta). Queda en la lista hasta que el usuario lo asigna o lo descarta.
 */
export const IMPORT_STATUSES = ['imported', 'ignored', 'failed', 'pending_assignment'] as const;
export type ImportStatus = (typeof IMPORT_STATUSES)[number];

/** El mail de donde salió un movimiento, para compararlo con lo que se cargó. */
export interface TransactionOrigin {
  mailbox: string;
  from: string;
  subject: string;
  receivedAt: string;
  /** Abre ese mail exacto en Gmail (búsqueda por Message-ID). */
  gmailUrl: string;
  /** Texto que leyó la plantilla; null en mails importados antes de guardarlo. */
  excerpt: string | null;
}

/** Lo que leyó la plantilla de un aviso sin destino todavía. */
export interface PendingMovement {
  type: 'income' | 'expense';
  /** String decimal con punto. */
  amount: string;
  currency: 'ARS' | 'USD';
  description: string;
  /** ISO. */
  occurredAt: string;
  /** Últimos 4 de la tarjeta del aviso; null si es un débito. */
  cardLastFour: string | null;
  destinationCbu: string | null;
}

export interface ImportedEmail {
  id: string;
  mailboxId: string;
  from: string;
  subject: string;
  receivedAt: string;
  status: ImportStatus;
  /** Por qué se ignoró o falló. */
  detail: string | null;
  transactionId: string | null;
  /** Solo en `pending_assignment`: el movimiento que espera destino. */
  movement: PendingMovement | null;
}

export const assignImportSchema = z.object({
  accountId: z.uuid('Elegí una cuenta'),
  creditCardId: z.uuid().nullable().optional(),
});
export type AssignImportInput = z.input<typeof assignImportSchema>;

/** Casilla vista desde el estado de la integración: sin contraseña. */
export interface MailboxStatus {
  id: string;
  email: string;
  enabled: boolean;
  lastSyncAt: string | null;
  lastError: string | null;
}

/** Resumen de la importación por mail del usuario. */
export interface MailStatus {
  /** Fecha del último mail recibido de todas sus casillas (ISO); null si no llegó ninguno. */
  lastEmailAt: string | null;
  /** Cantidad de avisos por estado; los estados sin avisos aparecen en 0. */
  counts: Record<ImportStatus, number>;
  mailboxes: MailboxStatus[];
}

/** Historial de avisos: una página, más nuevos primero. `from` filtra por remitente (contiene el texto). */
export const mailImportsQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(15),
  offset: z.coerce.number().int().min(0).default(0),
  from: z.string().trim().max(200).optional(),
});
export type MailImportsQuery = z.output<typeof mailImportsQuerySchema>;

/** Una página del historial de avisos, con el total para armar el paginado. */
export interface ImportedEmailsPage {
  items: ImportedEmail[];
  /** Cantidad de avisos que cumplen el filtro, sin paginar. */
  total: number;
  limit: number;
  offset: number;
}
