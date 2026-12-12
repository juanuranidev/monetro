import { Inject, Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import type {
  ConnectMercadoPagoInput,
  MercadoPagoConnection,
  MercadoPagoPaymentsPage,
  MercadoPagoPaymentsQuery,
} from '@monetro/shared';
import { connectMercadoPagoSchema } from '@monetro/shared';
import { and, count, desc, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { decrypt, encrypt } from '../../common/crypto.js';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { InjectJobs, type Jobs } from '../../jobs/jobs.module.js';
import { AccountsApi } from '../accounts/index.js';
import { BanksApi } from '../banks/index.js';
import { FixedDepositsApi } from '../fixed-deposits/index.js';
import { TransactionsApi } from '../transactions/index.js';
import { UsersApi } from '../users/index.js';
import {
  classifySettlementRow,
  needsParties,
  parseSettlementCsv,
  type SettlementRow,
} from './domain/settlement.js';
import {
  MERCADOPAGO_CLIENT,
  type MercadoPagoClient,
  MercadoPagoError,
} from './infrastructure/client.js';
import {
  mercadopagoConnections,
  mercadopagoPayments,
} from './infrastructure/mercadopago.schema.js';

const BANK_SLUG = 'mercadopago';
const POLL_ALL = 'poll-mercadopago';
const POLL_ONE = 'poll-mercadopago-one';
const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
/**
 * La primera sincronización trae los últimos 80 días. Mercado Pago rechaza rangos de 91 días
 * (HTTP 400 "Error creating Statement"); 80 días sí se aceptan.
 */
const FIRST_SYNC_DAYS = 80;
/** Un reporte manual nuevo como máximo cada 6 horas. */
const REQUEST_COOLDOWN_MS = 6 * HOUR_MS;
const SITE_ARGENTINA = 'MLA';
const REJECTED_TOKEN =
  'Mercado Pago rechazó el token. Desconectá y volvé a conectar con uno nuevo.';

type ConnectionRow = typeof mercadopagoConnections.$inferSelect;

const toConnection = (row: ConnectionRow): MercadoPagoConnection => ({
  id: row.id,
  accountId: row.accountId,
  enabled: row.enabled,
  lastSyncAt: row.lastSyncAt?.toISOString() ?? null,
  lastError: row.lastError,
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class MercadoPagoService implements OnApplicationBootstrap {
  private readonly logger = new Logger('MercadoPago');

  constructor(
    @InjectDb() private readonly db: Db,
    @InjectJobs() private readonly jobs: Jobs,
    @Inject(MERCADOPAGO_CLIENT) private readonly client: MercadoPagoClient,
    private readonly accounts: AccountsApi,
    private readonly banks: BanksApi,
    private readonly transactions: TransactionsApi,
    private readonly fixedDeposits: FixedDepositsApi,
    private readonly users: UsersApi,
  ) {}

  /** Cada 15 minutos se encola una sincronización por conexión; nunca dos a la vez de la misma. */
  async onApplicationBootstrap() {
    if (!this.jobs.started) return;
    const { boss } = this.jobs;
    await boss.createQueue(POLL_ALL);
    await boss.createQueue(POLL_ONE, { policy: 'stately', retryLimit: 2, retryBackoff: true });
    await boss.schedule(POLL_ALL, '*/15 * * * *');
    await boss.work(POLL_ALL, async () => {
      const rows = await this.db
        .select({ id: mercadopagoConnections.id })
        .from(mercadopagoConnections)
        .where(
          and(eq(mercadopagoConnections.enabled, true), isNull(mercadopagoConnections.deletedAt)),
        );
      for (const { id } of rows)
        await boss.send(POLL_ONE, { connectionId: id }, { singletonKey: id });
    });
    await boss.work<{ connectionId: string; manual?: boolean }>(POLL_ONE, async (jobs) => {
      for (const job of jobs) await this.poll(job.data.connectionId, job.data.manual);
    });
  }

  async get(userId: string): Promise<MercadoPagoConnection | null> {
    const row = await this.active(userId);
    return row ? toConnection(row) : null;
  }

  /** Historial de líneas procesadas del reporte, más nuevas primero, por página. Nunca trae tokens ni datos del pagador. */
  async payments(
    userId: string,
    { limit, offset }: MercadoPagoPaymentsQuery,
  ): Promise<MercadoPagoPaymentsPage> {
    const owned = eq(mercadopagoPayments.userId, userId);
    const [rows, [totals]] = await Promise.all([
      this.db
        .select()
        .from(mercadopagoPayments)
        .where(owned)
        .orderBy(desc(mercadopagoPayments.createdAt), desc(mercadopagoPayments.id))
        .limit(limit)
        .offset(offset),
      this.db.select({ total: count() }).from(mercadopagoPayments).where(owned),
    ]);
    const items = rows.map((r) => ({
      id: r.id,
      status: r.status,
      detail: r.detail,
      createdAt: r.createdAt.toISOString(),
      transactionId: r.transactionId,
    }));
    return { items, total: totals?.total ?? 0, limit, offset };
  }

  /**
   * Valida el token (cuenta de Argentina), crea la cuenta "Mercado Pago" y guarda la conexión.
   * El saldo que escribe la persona se nivela después de la primera sincronización.
   */
  async connect(userId: string, input: ConnectMercadoPagoInput): Promise<MercadoPagoConnection> {
    const { accessToken, currentBalance } = connectMercadoPagoSchema.parse(input);
    if (await this.active(userId)) {
      throw new DomainError('NAME_TAKEN', 'Mercado Pago ya está conectado');
    }
    let me: { id: string; siteId: string };
    try {
      me = await this.client.me(accessToken);
    } catch {
      throw this.rejected();
    }
    if (me.siteId !== SITE_ARGENTINA) throw this.rejected();

    const bankId = await this.banks.idBySlug(BANK_SLUG);
    if (!bankId) throw new DomainError('NOT_FOUND', 'Banco no encontrado');
    // Cada conexión arranca de cero: cuenta nueva y movimientos nuevos. Los de conexiones anteriores
    // no se vuelven a vincular.
    const account = await this.accounts.createAccount(userId, {
      name: 'Mercado Pago',
      currency: 'ARS',
      emoji: '💙',
      bankId,
      initialBalance: '0',
    });
    const [row] = await this.db
      .insert(mercadopagoConnections)
      .values({
        id: uuidv7(),
        userId,
        accountId: account.id,
        mpUserId: me.id,
        tokenSealed: encrypt(accessToken),
        pendingBalance: currentBalance,
      })
      .returning();
    await this.requestSync(userId);
    return toConnection(row!);
  }

  /**
   * Deja de sincronizar y borra el historial de pagos: una reconexión importa todo como movimientos nuevos.
   * La cuenta y sus movimientos se conservan, salvo con `deleteAccount`, que además borra la cuenta y sus movimientos.
   */
  /** Cuenta de la conexión activa, o null si no hay conexión. */
  async connectedAccountId(userId: string): Promise<string | null> {
    return (await this.active(userId))?.accountId ?? null;
  }

  async disconnect(userId: string, deleteAccount: boolean) {
    const row = await this.active(userId);
    if (!row) throw new DomainError('NOT_FOUND', 'Mercado Pago no está conectado');
    await this.db
      .update(mercadopagoConnections)
      .set({ deletedAt: new Date(), enabled: false, updatedAt: new Date() })
      .where(eq(mercadopagoConnections.id, row.id));
    await this.db.delete(mercadopagoPayments).where(eq(mercadopagoPayments.userId, userId));
    if (deleteAccount) {
      await this.fixedDeposits.removeOfAccount(userId, row.accountId);
      await this.transactions.removeOfAccount(userId, row.accountId);
      await this.accounts.deleteAccount(userId, row.accountId);
    }
  }

  /**
   * Encola una sincronización ya (o la corre en el momento si la cola está apagada). También pide un
   * reporte nuevo, porque el programado de Mercado Pago sale una sola vez por día.
   */
  async requestSync(userId: string) {
    const row = await this.active(userId);
    if (!row) throw new DomainError('NOT_FOUND', 'Mercado Pago no está conectado');
    if (this.jobs.started)
      await this.jobs.boss.send(
        POLL_ONE,
        { connectionId: row.id, manual: true },
        { singletonKey: row.id },
      );
    else await this.poll(row.id, true);
  }

  /**
   * Importa el reporte de cuenta de Mercado Pago: todos los movimientos del saldo (cobros, retiros,
   * transferencias y cargas), no solo los pagos. Primera sincronización: pide un reporte de 90 días
   * y, cuando está listo, nivela el saldo. Después toma los reportes nuevos que genera Mercado Pago
   * (el programado diario). Cada línea se reserva antes de crear el movimiento: no hay duplicados.
   */
  async poll(connectionId: string, manual = false) {
    const [conn] = await this.db
      .select()
      .from(mercadopagoConnections)
      .where(
        and(eq(mercadopagoConnections.id, connectionId), isNull(mercadopagoConnections.deletedAt)),
      );
    if (!conn?.enabled) return;
    const startedAt = new Date();
    const token = decrypt(conn.tokenSealed);
    const firstSync = conn.lastSyncAt === null;
    const since = firstSync
      ? new Date(startedAt.getTime() - FIRST_SYNC_DAYS * DAY_MS)
      : new Date(conn.lastSyncAt!.getTime() - DAY_MS);
    const from = conn.lastReportAt ?? since;
    try {
      const reports = await this.client.reports(token);
      if (
        (firstSync || manual) &&
        !reports.some(
          (r) => r.manual && r.createdAt.getTime() > startedAt.getTime() - REQUEST_COOLDOWN_MS,
        )
      ) {
        await this.client.requestReport(token, since, startedAt);
      }

      const ready = reports
        .filter((r) => r.status === 'processed' && r.fileName && r.createdAt > from)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      // La primera sincronización no termina hasta tener un reporte que cubra desde el inicio del rango.
      const covered =
        !firstSync || ready.some((r) => r.beginDate.getTime() <= since.getTime() + DAY_MS);
      if (!covered) {
        await this.db
          .update(mercadopagoConnections)
          .set({ lastError: null, updatedAt: new Date() })
          .where(eq(mercadopagoConnections.id, conn.id));
        return;
      }

      // Primera sincronización: todo queda confirmado, para que el ajuste de saldo sea exacto.
      // Después se respeta la preferencia del usuario.
      const { importMode } = await this.users.getSettings(conn.userId);
      const mode = firstSync ? 'confirmed' : importMode;
      let lastReportAt = conn.lastReportAt;
      for (const report of ready) {
        const rows = parseSettlementCsv(await this.client.downloadReport(token, report.fileName));
        for (const row of rows) await this.processRow(conn, token, row, mode);
        lastReportAt = report.createdAt;
      }

      if (conn.pendingBalance !== null) {
        await this.transactions.adjustBalance(conn.userId, conn.accountId, {
          bankBalance: conn.pendingBalance,
          currency: 'ARS',
        });
      }
      await this.db
        .update(mercadopagoConnections)
        .set({
          lastSyncAt: startedAt,
          lastReportAt,
          lastError: null,
          pendingBalance: null,
          updatedAt: new Date(),
        })
        .where(eq(mercadopagoConnections.id, conn.id));
    } catch (e) {
      const message = (e as Error).message;
      this.logger.warn(`Conexión ${conn.id}: ${message}`);
      // Token rechazado o sin permiso: se desactiva en vez de reintentar cada 15 minutos.
      if (e instanceof MercadoPagoError && (e.status === 401 || e.status === 403)) {
        await this.db
          .update(mercadopagoConnections)
          .set({ enabled: false, lastError: REJECTED_TOKEN, updatedAt: new Date() })
          .where(eq(mercadopagoConnections.id, conn.id));
        return;
      }
      await this.db
        .update(mercadopagoConnections)
        .set({ lastError: message, updatedAt: new Date() })
        .where(eq(mercadopagoConnections.id, conn.id));
      throw e;
    }
  }

  private async processRow(
    conn: ConnectionRow,
    token: string,
    row: SettlementRow,
    importMode: 'confirmed' | 'pending_review',
  ) {
    // Si falla la consulta del detalle, se corta la sincronización y la línea se reintenta después.
    const parties = needsParties(row)
      ? await this.client.paymentParties(token, row.sourceId)
      : null;
    const verdict = classifySettlementRow(row, conn.mpUserId, parties);

    // Se reserva la línea antes de crear el movimiento: si ya estaba, no se hace nada.
    const [claimed] = await this.db
      .insert(mercadopagoPayments)
      .values({
        id: uuidv7(),
        userId: conn.userId,
        paymentId: row.key,
        status: verdict.action === 'ignore' ? 'ignored' : 'failed',
        detail: verdict.action === 'ignore' ? verdict.reason : 'Se cortó mientras se procesaba',
      })
      .onConflictDoNothing()
      .returning({ id: mercadopagoPayments.id });
    if (!claimed || verdict.action === 'ignore') return;

    try {
      const tx = await this.transactions.createFromImport(
        conn.userId,
        {
          type: verdict.type,
          amount: verdict.amount,
          currency: 'ARS',
          description: verdict.description,
          occurredAt: verdict.occurredAt,
          accountId: conn.accountId,
          creditCardId: null,
          excludeFromStats: verdict.excludeFromStats,
        },
        importMode,
        'mercadopago',
      );
      await this.db
        .update(mercadopagoPayments)
        .set({ status: 'imported', detail: null, transactionId: tx.id })
        .where(eq(mercadopagoPayments.id, claimed.id));
      // Si ya hay una única pata en otra cuenta propia (mismo día y monto), se vinculan. Un error acá no
      // marca el pago como fallido: el movimiento ya está creado.
      await this.transactions
        .matchTransfers(conn.userId, [tx.id])
        .catch((e) => this.logger.warn(`Vínculo automático: ${(e as Error).message}`));
    } catch (e) {
      await this.db
        .update(mercadopagoPayments)
        .set({ status: 'failed', detail: (e as Error).message })
        .where(eq(mercadopagoPayments.id, claimed.id));
    }
  }

  private async active(userId: string) {
    const [row] = await this.db
      .select()
      .from(mercadopagoConnections)
      .where(
        and(eq(mercadopagoConnections.userId, userId), isNull(mercadopagoConnections.deletedAt)),
      );
    return row ?? null;
  }

  private rejected() {
    return new DomainError(
      'VALIDATION_ERROR',
      'Mercado Pago rechazó el token. Revisá que sea el Access Token de producción de una cuenta de Argentina.',
    );
  }
}
