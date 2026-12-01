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

export const IMPORT_STATUSES = ['imported', 'ignored', 'failed'] as const;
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
}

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
