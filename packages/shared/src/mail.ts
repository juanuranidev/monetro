import { z } from 'zod';
import { emailSchema } from './auth.js';

export const connectMailboxSchema = z.object({
  email: emailSchema,
  // Google la muestra en 4 grupos de 4 letras; se aceptan con o sin espacios.
  appPassword: z
    .string()
    .transform((s) => s.replace(/\s+/g, ''))
    .pipe(z.string().regex(/^[a-z]{16}$/i, 'La contraseña de aplicación tiene 16 letras')),
  defaultAccountId: z.uuid('Elegí una cuenta'),
});
export type ConnectMailboxInput = z.input<typeof connectMailboxSchema>;

export const updateMailboxSchema = z
  .object({ defaultAccountId: z.uuid('Elegí una cuenta'), enabled: z.boolean() })
  .partial();
export type UpdateMailboxInput = z.input<typeof updateMailboxSchema>;

export interface Mailbox {
  id: string;
  email: string;
  /** Cuenta donde van los movimientos que no traen una tarjeta reconocible. */
  defaultAccountId: string;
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

/**
 * Bancos y tipos de aviso que la app lee. `supported: false` = todavía no hay plantilla
 * (se muestra como próximamente, nunca como soportado). Los pendientes salen de CLAUDE.md.
 */
export const MAIL_BANKS = [
  {
    name: 'Banco Santander',
    supported: true,
    notices: [
      { kind: 'Consumo con tarjeta de crédito', supported: true },
      { kind: 'Anulación de consumo', supported: true },
      { kind: 'Consumo con tarjeta de débito', supported: false },
      { kind: 'Transferencia enviada', supported: true },
      { kind: 'Transferencia recibida', supported: false },
      { kind: 'Pago de tarjeta', supported: false },
    ],
  },
  { name: 'Otros bancos', supported: false, notices: [] },
] as const satisfies readonly {
  name: string;
  supported: boolean;
  notices: readonly { kind: string; supported: boolean }[];
}[];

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
