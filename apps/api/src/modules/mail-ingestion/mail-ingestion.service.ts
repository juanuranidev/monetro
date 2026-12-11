import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type {
  AssignImportInput,
  ConnectMailboxInput,
  ImportedEmail,
  ImportedEmailsPage,
  ImportStatus,
  Mailbox,
  MailImportsQuery,
  MailStatus,
  PendingMovement,
  TransactionOrigin,
  UpdateMailboxInput,
} from '@monetro/shared';
import { assignImportSchema, connectMailboxSchema } from '@monetro/shared';
import { and, count, desc, eq, ilike, isNull, max } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { decrypt, encrypt } from '../../common/crypto.js';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { InjectJobs, type Jobs } from '../../jobs/jobs.module.js';
import { AccountsApi } from '../accounts/index.js';
import { BanksApi } from '../banks/index.js';
import { TransactionsApi } from '../transactions/index.js';
import { UsersApi } from '../users/index.js';
import { fetchMails, verifyLogin } from './infrastructure/imap.js';
import { importedEmails, mailboxes } from './infrastructure/mail.schema.js';
import { BANK_PARSERS, type BankParser, type IncomingMail } from './parsers/bank-parser.js';
import { htmlToText } from './parsers/html-text.js';

const POLL_ALL = 'poll-mailboxes';
const POLL_ONE = 'poll-mailbox';
/** En la primera sincronización se miran los últimos 30 días. */
const FIRST_SYNC_DAYS = 30;
const EXCERPT_MAX = 4000;

/** Busca ese mail exacto en la casilla correcta de Gmail. */
const gmailUrl = (mailbox: string, messageId: string) =>
  `https://mail.google.com/mail/?authuser=${encodeURIComponent(mailbox)}#search/${encodeURIComponent(
    `rfc822msgid:${messageId.replace(/^<|>$/g, '')}`,
  )}`;

const notFound = () => new DomainError('NOT_FOUND', 'Casilla no encontrada');

const toMailbox = (row: typeof mailboxes.$inferSelect): Mailbox => ({
  id: row.id,
  email: row.email,
  defaultAccountId: row.defaultAccountId,
  enabled: row.enabled,
  lastSyncAt: row.lastSyncAt?.toISOString() ?? null,
  lastError: row.lastError,
  createdAt: row.createdAt.toISOString(),
});

type MailboxRow = typeof mailboxes.$inferSelect;

@Injectable()
export class MailIngestionService implements OnApplicationBootstrap {
  private readonly logger = new Logger('MailIngestion');

  constructor(
    @InjectDb() private readonly db: Db,
    @InjectJobs() private readonly jobs: Jobs,
    @Inject(BANK_PARSERS) private readonly parsers: BankParser[],
    private readonly accounts: AccountsApi,
    private readonly transactions: TransactionsApi,
    private readonly users: UsersApi,
    private readonly banks: BanksApi,
  ) {}

  /** Plantillas de los bancos del catálogo que tienen importación de mails activa. */
  private async activeParsers() {
    const slugs = new Set(await this.banks.mailImportSlugs());
    return this.parsers.filter((p) => slugs.has(p.bankSlug));
  }

  /** Cada 5 minutos se encola una sincronización por casilla; nunca dos a la vez de la misma. */
  async onApplicationBootstrap() {
    if (!this.jobs.started) return;
    const { boss } = this.jobs;
    await boss.createQueue(POLL_ALL);
    await boss.createQueue(POLL_ONE, { policy: 'stately', retryLimit: 2, retryBackoff: true });
    await boss.schedule(POLL_ALL, '*/5 * * * *');
    await boss.work(POLL_ALL, async () => {
      const rows = await this.db
        .select({ id: mailboxes.id })
        .from(mailboxes)
        .where(and(eq(mailboxes.enabled, true), isNull(mailboxes.deletedAt)));
      for (const { id } of rows) await boss.send(POLL_ONE, { mailboxId: id }, { singletonKey: id });
    });
    await boss.work<{ mailboxId: string }>(POLL_ONE, async (jobs) => {
      for (const job of jobs) await this.poll(job.data.mailboxId);
    });
  }

  // --- Casillas

  async list(userId: string) {
    const rows = await this.db
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.userId, userId), isNull(mailboxes.deletedAt)))
      .orderBy(mailboxes.createdAt);
    return rows.map(toMailbox);
  }

  /** Prueba la conexión antes de guardar: así el usuario se entera ya si la contraseña está mal. */
  async connect(userId: string, input: ConnectMailboxInput) {
    const { email, appPassword, defaultAccountId } = connectMailboxSchema.parse(input);
    if (defaultAccountId)
      await this.accounts.getPostableAccount(userId, {
        accountId: defaultAccountId,
        creditCardId: null,
      });
    const error = await verifyLogin(email, appPassword);
    if (error) {
      throw new DomainError(
        'MAIL_CONNECTION_FAILED',
        `Gmail rechazó el acceso. Revisá el email y la contraseña de aplicación. (${error})`,
      );
    }
    const existing = await this.db
      .select({ id: mailboxes.id })
      .from(mailboxes)
      .where(
        and(eq(mailboxes.userId, userId), eq(mailboxes.email, email), isNull(mailboxes.deletedAt)),
      );
    if (existing.length) throw new DomainError('NAME_TAKEN', 'Esa casilla ya está conectada');
    const [row] = await this.db
      .insert(mailboxes)
      .values({
        id: uuidv7(),
        userId,
        email,
        passwordSealed: encrypt(appPassword),
        defaultAccountId: defaultAccountId ?? null,
      })
      .returning();
    await this.requestSync(userId, row!.id);
    return toMailbox(row!);
  }

  async update(userId: string, id: string, input: UpdateMailboxInput) {
    if (input.defaultAccountId) {
      await this.accounts.getPostableAccount(userId, {
        accountId: input.defaultAccountId,
        creditCardId: null,
      });
    }
    const [row] = await this.db
      .update(mailboxes)
      .set({ ...input, updatedAt: new Date() })
      .where(this.owned(userId, id))
      .returning();
    if (!row) throw notFound();
    return toMailbox(row);
  }

  async remove(userId: string, id: string) {
    const [row] = await this.db
      .update(mailboxes)
      .set({ deletedAt: new Date(), enabled: false })
      .where(this.owned(userId, id))
      .returning({ id: mailboxes.id });
    if (!row) throw notFound();
  }

  /** Casillas que importan a esta cuenta (solo para mostrar qué se va a desconectar). */
  async mailboxesForAccount(userId: string, accountId: string) {
    return this.db
      .select({ email: mailboxes.email })
      .from(mailboxes)
      .where(
        and(
          eq(mailboxes.userId, userId),
          eq(mailboxes.defaultAccountId, accountId),
          isNull(mailboxes.deletedAt),
        ),
      );
  }

  /** Desconecta las casillas que importan a esta cuenta (al borrar la cuenta, no quedan apuntando a nada). */
  async removeForAccount(userId: string, accountId: string) {
    await this.db
      .update(mailboxes)
      .set({ deletedAt: new Date(), enabled: false })
      .where(
        and(
          eq(mailboxes.userId, userId),
          eq(mailboxes.defaultAccountId, accountId),
          isNull(mailboxes.deletedAt),
        ),
      );
  }

  /** Encola una sincronización ya (o la corre en el momento si la cola está apagada). */
  async requestSync(userId: string, id: string) {
    const [row] = await this.db
      .select({ id: mailboxes.id })
      .from(mailboxes)
      .where(this.owned(userId, id));
    if (!row) throw notFound();
    if (this.jobs.started)
      await this.jobs.boss.send(POLL_ONE, { mailboxId: id }, { singletonKey: id });
    else await this.poll(id);
  }

  /** El mail de donde salió un movimiento. 404 si el movimiento no vino de un mail. */
  async originOf(userId: string, transactionId: string): Promise<TransactionOrigin> {
    const [row] = await this.db
      .select({ email: importedEmails, mailbox: mailboxes.email })
      .from(importedEmails)
      .innerJoin(mailboxes, eq(mailboxes.id, importedEmails.mailboxId))
      .where(
        and(eq(importedEmails.userId, userId), eq(importedEmails.transactionId, transactionId)),
      );
    if (!row) throw new DomainError('NOT_FOUND', 'Este movimiento no vino de un mail');
    return {
      mailbox: row.mailbox,
      from: row.email.from,
      subject: row.email.subject,
      receivedAt: row.email.receivedAt.toISOString(),
      gmailUrl: gmailUrl(row.mailbox, row.email.messageId),
      excerpt: row.email.excerpt,
    };
  }

  /** Resumen de la importación: último mail recibido, avisos por estado y casillas (sin contraseña). */
  async status(userId: string): Promise<MailStatus> {
    const boxes = await this.list(userId);
    const [byStatus, [last]] = await Promise.all([
      this.db
        .select({ status: importedEmails.status, total: count() })
        .from(importedEmails)
        .where(eq(importedEmails.userId, userId))
        .groupBy(importedEmails.status),
      this.db
        .select({ lastEmailAt: max(importedEmails.receivedAt) })
        .from(importedEmails)
        .where(eq(importedEmails.userId, userId)),
    ]);
    const counts: MailStatus['counts'] = {
      imported: 0,
      ignored: 0,
      failed: 0,
      pending_assignment: 0,
    };
    for (const row of byStatus) counts[row.status] = row.total;
    return {
      lastEmailAt: last?.lastEmailAt ? new Date(last.lastEmailAt).toISOString() : null,
      counts,
      mailboxes: boxes.map((b) => ({
        id: b.id,
        email: b.email,
        enabled: b.enabled,
        lastSyncAt: b.lastSyncAt,
        lastError: b.lastError,
      })),
    };
  }

  /** Una página del historial de avisos (más nuevos primero), con el total del filtro. */
  async listImports(
    userId: string,
    { limit, offset, from }: MailImportsQuery,
  ): Promise<ImportedEmailsPage> {
    const owned = eq(importedEmails.userId, userId);
    const where = from ? and(owned, ilike(importedEmails.from, `%${escapeLike(from)}%`)) : owned;
    const [rows, [totals]] = await Promise.all([
      this.db
        .select()
        .from(importedEmails)
        .where(where)
        .orderBy(desc(importedEmails.createdAt), desc(importedEmails.id))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(importedEmails).where(where),
    ]);
    const items = rows.map((r) => ({
      id: r.id,
      mailboxId: r.mailboxId,
      from: r.from,
      subject: r.subject,
      receivedAt: r.receivedAt.toISOString(),
      status: r.status,
      detail: r.detail,
      transactionId: r.transactionId,
      movement: r.movement ?? null,
    }));
    return { items, total: totals?.total ?? 0, limit, offset };
  }

  /**
   * Asigna un aviso pendiente a una cuenta (débito) o a una tarjeta (crédito) y crea el movimiento.
   * Reclama el aviso antes de crear el movimiento: dos asignaciones a la vez no crean dos.
   */
  async assignImport(userId: string, id: string, input: AssignImportInput) {
    const body = assignImportSchema.parse(input);
    const row = await this.pendingImport(userId, id);
    const movement = row.movement;
    if (movement.cardLastFour && !body.creditCardId)
      throw new DomainError('VALIDATION_ERROR', 'Es un consumo con tarjeta: elegí la tarjeta');
    if (!movement.cardLastFour && body.creditCardId)
      throw new DomainError('VALIDATION_ERROR', 'Es un débito: va a una cuenta, no a una tarjeta');
    const target = await this.accounts.getPostableAccount(userId, {
      accountId: body.accountId,
      creditCardId: body.creditCardId ?? null,
    });
    const claimed = await this.db
      .update(importedEmails)
      .set({ status: 'imported', detail: null })
      .where(and(eq(importedEmails.id, id), eq(importedEmails.status, 'pending_assignment')))
      .returning({ id: importedEmails.id });
    if (!claimed.length) throw new DomainError('NOT_FOUND', 'Aviso no encontrado o ya asignado');
    try {
      const tx = await this.createMovement(userId, movement, {
        accountId: target.accountId,
        creditCardId: target.creditCardId,
      });
      await this.db
        .update(importedEmails)
        .set({ transactionId: tx.id, movement: null })
        .where(eq(importedEmails.id, id));
      return tx;
    } catch (e) {
      await this.db
        .update(importedEmails)
        .set({ status: 'pending_assignment', detail: (e as Error).message })
        .where(eq(importedEmails.id, id));
      throw e;
    }
  }

  /** Descarta un aviso pendiente: no crea movimiento y deja de aparecer como pendiente. */
  async discardImport(userId: string, id: string) {
    await this.pendingImport(userId, id);
    await this.db
      .update(importedEmails)
      .set({ status: 'ignored', detail: 'Descartado por el usuario', movement: null })
      .where(and(eq(importedEmails.id, id), eq(importedEmails.status, 'pending_assignment')));
  }

  private async pendingImport(userId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(importedEmails)
      .where(and(eq(importedEmails.id, id), eq(importedEmails.userId, userId)));
    if (!row || row.status !== 'pending_assignment' || !row.movement)
      throw new DomainError('NOT_FOUND', 'Aviso no encontrado o ya resuelto');
    return { ...row, movement: row.movement };
  }

  /**
   * Vuelve a procesar un aviso ignorado o fallido. Se borra su registro y se retrocede la última
   * revisión hasta el día del mail: la búsqueda arranca desde ahí y lo vuelve a traer.
   */
  async retryImport(userId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(importedEmails)
      .where(and(eq(importedEmails.id, id), eq(importedEmails.userId, userId)));
    if (!row) throw new DomainError('NOT_FOUND', 'Aviso no encontrado');
    if (row.status === 'imported' || row.transactionId) {
      throw new DomainError('VALIDATION_ERROR', 'Solo se reprocesan avisos ignorados o fallidos');
    }
    const [mailbox] = await this.db
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.id, row.mailboxId), isNull(mailboxes.deletedAt)));
    if (!mailbox) throw notFound();
    await this.db.delete(importedEmails).where(eq(importedEmails.id, id));
    if (!mailbox.lastSyncAt || mailbox.lastSyncAt > row.receivedAt) {
      await this.db
        .update(mailboxes)
        .set({ lastSyncAt: row.receivedAt })
        .where(eq(mailboxes.id, mailbox.id));
    }
    await this.requestSync(userId, mailbox.id);
  }

  // --- Sincronización

  /** Lee los avisos nuevos de una casilla y los importa. Deja el último error a la vista del usuario. */
  async poll(mailboxId: string) {
    const [mailbox] = await this.db
      .select()
      .from(mailboxes)
      .where(and(eq(mailboxes.id, mailboxId), isNull(mailboxes.deletedAt)));
    if (!mailbox?.enabled) return;
    const startedAt = new Date();
    const since = mailbox.lastSyncAt ?? new Date(Date.now() - FIRST_SYNC_DAYS * 86_400_000);
    try {
      const parsers = await this.activeParsers();
      const mails = fetchMails(
        mailbox.email,
        decrypt(mailbox.passwordSealed),
        parsers.flatMap((p) => p.senders),
        // IMAP filtra por día: se pide desde el día anterior y la deduplicación hace el resto.
        new Date(since.getTime() - 86_400_000),
        (messageId) => this.alreadyImported(mailbox.userId, messageId),
      );
      for await (const mail of mails) await this.ingest(mailbox, mail);
      await this.db
        .update(mailboxes)
        .set({ lastSyncAt: startedAt, lastError: null })
        .where(eq(mailboxes.id, mailbox.id));
    } catch (e) {
      const err = e as { responseText?: string; authenticationFailed?: boolean };
      const message = err.responseText ?? (e as Error).message;
      this.logger.warn(`Casilla ${mailbox.id}: ${message}`);
      // Contraseña rechazada: se desactiva en vez de reintentar cada 5 minutos (Google bloquea
      // las cuentas con muchos intentos fallidos). El usuario la vuelve a conectar.
      if (err.authenticationFailed) {
        await this.db
          .update(mailboxes)
          .set({
            enabled: false,
            lastError:
              'Gmail rechazó la contraseña de aplicación. Desconectá la casilla y conectala con una nueva.',
          })
          .where(eq(mailboxes.id, mailbox.id));
        return;
      }
      await this.db
        .update(mailboxes)
        .set({ lastError: message })
        .where(eq(mailboxes.id, mailbox.id));
      throw e;
    }
  }

  /**
   * Procesa un mail: plantilla → cuenta o tarjeta → movimiento. Siempre deja un registro.
   * Primero reserva el Message-ID (índice único): si ya estaba, no hace nada, así un mismo
   * aviso nunca crea dos movimientos aunque se procese dos veces o en paralelo.
   */
  async ingest(mailbox: MailboxRow, mail: IncomingMail) {
    const [claimed] = await this.db
      .insert(importedEmails)
      .values({
        id: uuidv7(),
        userId: mailbox.userId,
        mailboxId: mailbox.id,
        messageId: mail.messageId,
        from: mail.from,
        subject: mail.subject.slice(0, 300),
        receivedAt: mail.date,
        excerpt: (htmlToText(mail.html) || mail.text).slice(0, EXCERPT_MAX),
        status: 'failed',
        detail: 'Se cortó mientras se procesaba',
      })
      .onConflictDoNothing()
      .returning({ id: importedEmails.id });
    if (!claimed) return;

    const record = (
      status: ImportStatus,
      detail: string | null,
      transactionId: string | null = null,
      movement: PendingMovement | null = null,
    ) =>
      this.db
        .update(importedEmails)
        .set({ status, detail, transactionId, movement })
        .where(eq(importedEmails.id, claimed.id));

    const parser = (await this.activeParsers()).find((p) => p.canParse(mail));
    if (!parser) return record('ignored', 'No hay una plantilla disponible para este remitente');
    try {
      const parsed = parser.parse(mail);
      if (!parsed) return record('ignored', 'No es un aviso de movimiento');
      const movement: PendingMovement = {
        type: parsed.type,
        amount: parsed.amount,
        currency: parsed.currency,
        description: parsed.description,
        occurredAt: parsed.occurredAt.toISOString(),
        cardLastFour: parsed.cardLastFour,
        destinationCbu: parsed.destinationCbu ?? null,
      };
      // Consumo con tarjeta: va a los movimientos de esa tarjeta. Si la tarjeta no está cargada,
      // el aviso queda pendiente hasta que el usuario la asigne o lo descarte.
      if (parsed.cardLastFour) {
        const card = await this.accounts.findCardByLastFour(mailbox.userId, parsed.cardLastFour);
        if (!card)
          return record(
            'pending_assignment',
            `Falta asignar la tarjeta terminada en ${parsed.cardLastFour}`,
            null,
            movement,
          );
        const tx = await this.createMovement(mailbox.userId, movement, {
          accountId: card.accountId,
          creditCardId: card.id,
        });
        return record('imported', null, tx.id);
      }
      // Débito: va a la cuenta de la casilla; si el aviso viene en otra moneda, a la cuenta del mismo
      // banco en esa moneda. Sin cuenta (o con más de una candidata), queda pendiente hasta que el usuario la asigne.
      if (!mailbox.defaultAccountId)
        return record('pending_assignment', 'Falta asignar la cuenta', null, movement);
      const candidates = await this.accounts.sameBankAccountsInCurrency(
        mailbox.userId,
        mailbox.defaultAccountId,
        movement.currency,
      );
      if (candidates.length > 1)
        return record(
          'pending_assignment',
          `Hay más de una cuenta en ${movement.currency} del banco: asignala a mano`,
          null,
          movement,
        );
      const tx = await this.createMovement(mailbox.userId, movement, {
        accountId: candidates[0] ?? mailbox.defaultAccountId,
        creditCardId: null,
      });
      return record('imported', null, tx.id);
    } catch (e) {
      return record('failed', (e as Error).message);
    }
  }

  /** Crea el movimiento de un aviso según la preferencia del usuario (pendiente o confirmado). */
  private async createMovement(
    userId: string,
    m: PendingMovement,
    target: { accountId: string; creditCardId: string | null },
  ) {
    const { importMode } = await this.users.getSettings(userId);
    const tx = await this.transactions.createFromImport(
      userId,
      {
        type: m.type,
        amount: m.amount,
        currency: m.currency,
        description: m.description,
        occurredAt: new Date(m.occurredAt),
        destinationCbu: m.destinationCbu,
        ...target,
      },
      importMode,
    );
    // Puede ser la otra pata de un movimiento ya cargado en otra cuenta (modo automático).
    await this.transactions.matchTransfers(userId, [tx.id]).catch(() => undefined);
    return tx;
  }

  private async alreadyImported(userId: string, messageId: string) {
    const [row] = await this.db
      .select({ id: importedEmails.id })
      .from(importedEmails)
      .where(and(eq(importedEmails.userId, userId), eq(importedEmails.messageId, messageId)));
    return !!row;
  }

  private owned(userId: string, id: string) {
    return and(eq(mailboxes.id, id), eq(mailboxes.userId, userId), isNull(mailboxes.deletedAt));
  }
}

/** Escapa `%`, `_` y `\` para usarlos literales dentro de un LIKE. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);
