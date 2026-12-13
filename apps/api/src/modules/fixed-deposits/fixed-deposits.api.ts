import { Injectable } from '@nestjs/common';
import {
  type Currency,
  type Account,
  type CreateAccountWithFixedDepositInput,
  createAccountWithFixedDepositSchema,
  type CreateFixedDepositInput,
  createFixedDepositSchema,
  type FixedDeposit,
  type FixedDepositImportPreview,
  type FixedDepositMaturity,
  type FixedDepositImportRow,
  fixedDepositImportFieldsSchema,
  type SettleFixedDepositInput,
  settleFixedDepositSchema,
} from '@monetro/shared';
import { and, eq, gte, isNull, lte } from 'drizzle-orm';
import { Decimal } from 'decimal.js';
import readXlsxFile from 'read-excel-file/node';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { AccountsApi } from '../accounts/index.js';
import { BanksApi } from '../banks/index.js';
import { TransactionsApi } from '../transactions/index.js';
import { UsersApi } from '../users/index.js';
import { interestAt, statusAt, valueAt } from './domain/valuation.js';
import { fixedDeposits } from './infrastructure/fixed-deposits.schema.js';
import { FIXED_DEPOSIT_PARSERS } from './parsers/index.js';
import { todayInBuenosAires } from '@monetro/shared';

type Row = typeof fixedDeposits.$inferSelect;

const notFound = () => new DomainError('NOT_FOUND', 'Plazo fijo no encontrado');
const alreadySettled = () => new DomainError('VALIDATION_ERROR', 'Este plazo fijo ya está cobrado');

const fingerprintOf = (
  f: Pick<Row, 'accountId' | 'startDate' | 'maturityDate'> & { principal: string; tna: string },
) =>
  [
    f.accountId,
    f.startDate,
    f.maturityDate,
    new Decimal(f.principal).toFixed(4),
    new Decimal(f.tna).toFixed(4),
  ].join('|');

/** Medianoche en Buenos Aires: el movimiento cae en la fecha elegida. */
const atBuenosAires = (date: string) => `${date}T00:00:00-03:00`;

type Context = {
  accounts: Map<string, { name: string; emoji: string; bankId: string | null }>;
  banks: Map<string, { id: string; name: string; emoji: string }>;
  includeAccruedInterest: boolean;
};

@Injectable()
export class FixedDepositsApi {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly accounts: AccountsApi,
    private readonly transactions: TransactionsApi,
    private readonly banks: BanksApi,
    private readonly users: UsersApi,
  ) {}

  async list(userId: string): Promise<FixedDeposit[]> {
    const [rows, ctx] = await Promise.all([
      this.db
        .select()
        .from(fixedDeposits)
        .where(and(eq(fixedDeposits.userId, userId), isNull(fixedDeposits.deletedAt)))
        .orderBy(fixedDeposits.maturityDate),
      this.context(userId),
    ]);
    const today = todayInBuenosAires();
    // Un plazo de una cuenta borrada no se muestra (ni en el simulador ni en la lista).
    return rows
      .filter((row) => ctx.accounts.has(row.accountId))
      .map((row) => this.toDto(row, ctx, today));
  }

  /** Borra los plazos de una cuenta (con sus movimientos). Lo llama el borrado de la cuenta. */
  async removeOfAccount(userId: string, accountId: string) {
    const rows = await this.db
      .select({ id: fixedDeposits.id })
      .from(fixedDeposits)
      .where(
        and(
          eq(fixedDeposits.userId, userId),
          eq(fixedDeposits.accountId, accountId),
          isNull(fixedDeposits.deletedAt),
        ),
      );
    for (const row of rows) await this.remove(userId, row.id);
  }

  /**
   * Plazos fijos colocados a cada fecha de `asOfs` ("AAAA-MM-DD"): constituidos y sin cobrar a esa fecha,
   * con su valor a esa fecha (como `value` de `list`: según la preferencia, con o sin el interés devengado).
   */
  async heldValues(
    userId: string,
    asOfs: string[],
  ): Promise<{ asOf: string; accountId: string; currency: Currency; value: string }[]> {
    const [allRows, ctx] = await Promise.all([
      this.db
        .select()
        .from(fixedDeposits)
        .where(and(eq(fixedDeposits.userId, userId), isNull(fixedDeposits.deletedAt))),
      this.context(userId),
    ]);
    // Los plazos de una cuenta borrada no suman al capital.
    const rows = allRows.filter((row) => ctx.accounts.has(row.accountId));
    return asOfs.flatMap((asOf) =>
      rows
        .filter((row) => row.startDate <= asOf && !(row.settledAt && row.settledAt <= asOf))
        .map((row) => ({
          asOf,
          accountId: row.accountId,
          currency: row.currency,
          value: valueAt({ ...row, asOf }, ctx.includeAccruedInterest).toFixed(4),
        })),
    );
  }

  /** Plazos sin cobrar que vencen entre dos fechas (AAAA-MM-DD), con capital más interés total. */
  async maturities(userId: string, from: string, to: string): Promise<FixedDepositMaturity[]> {
    const [rows, ctx] = await Promise.all([
      this.db
        .select()
        .from(fixedDeposits)
        .where(
          and(
            eq(fixedDeposits.userId, userId),
            isNull(fixedDeposits.deletedAt),
            isNull(fixedDeposits.settledAt),
            gte(fixedDeposits.maturityDate, from),
            lte(fixedDeposits.maturityDate, to),
          ),
        )
        .orderBy(fixedDeposits.maturityDate),
      this.context(userId),
    ]);
    return rows
      .filter((row) => ctx.accounts.has(row.accountId))
      .map((row) => ({
        label: row.label,
        accountId: row.accountId,
        currency: row.currency,
        maturityDate: row.maturityDate,
        amount: valueAt({ ...row, asOf: row.maturityDate }, true).toFixed(4),
      }));
  }

  async create(userId: string, input: CreateFixedDepositInput): Promise<FixedDeposit> {
    const data = createFixedDepositSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, {
      accountId: data.accountId,
      creditCardId: null,
    });
    const row = {
      accountId: account.accountId,
      principal: data.principal,
      tna: data.tna,
      startDate: data.startDate,
      maturityDate: data.maturityDate,
    };
    await this.assertNotLoaded(userId, fingerprintOf(row));

    // La salida de la cuenta de origen: es una colocación propia, por eso va fuera de estadísticas.
    const outflow = await this.transactions.create(userId, {
      type: 'expense',
      amount: data.principal,
      currency: account.currency,
      description: `Plazo fijo${data.label ? ` ${data.label}` : ''} (TNA ${data.tna}%)`,
      occurredAt: atBuenosAires(data.startDate),
      accountId: account.accountId,
      creditCardId: null,
      categoryId: null,
      excludeFromStats: true,
    });

    const id = uuidv7();
    try {
      const [saved] = await this.db
        .insert(fixedDeposits)
        .values({
          id,
          userId,
          ...row,
          currency: account.currency,
          label: data.label,
          fingerprint: fingerprintOf(row),
          outflowTransactionId: outflow.id,
        })
        .returning();
      return this.toDto(saved!, await this.context(userId));
    } catch (error) {
      // Si no se pudo guardar el plazo fijo, no queda un movimiento huérfano.
      await this.transactions.remove(userId, outflow.id);
      throw error;
    }
  }

  /**
   * Alta de cuenta con un plazo fijo opcional, en un solo paso. El plazo sale de la cuenta nueva:
   * si no se puede crear, se borra la cuenta para no dejar nada a medias.
   */
  async createAccountWithFixedDeposit(
    userId: string,
    input: CreateAccountWithFixedDepositInput,
  ): Promise<Account> {
    const { fixedDeposit, ...accountInput } = createAccountWithFixedDepositSchema.parse(input);
    const account = await this.accounts.createAccount(userId, accountInput);
    if (!fixedDeposit) return account;
    try {
      await this.create(userId, { ...fixedDeposit, accountId: account.id });
    } catch (error) {
      await this.accounts.deleteAccount(userId, account.id);
      throw error;
    }
    return account;
  }

  /**
   * Cobro (al vencer o con rescate anticipado) con la ganancia real que informó el banco.
   * Entran dos movimientos a la cuenta de origen: el capital, fuera de estadísticas, y la ganancia,
   * que sí cuenta. El cobro se reserva antes de crear los movimientos: no se puede cobrar dos veces.
   */
  async settle(userId: string, id: string, input: SettleFixedDepositInput): Promise<FixedDeposit> {
    const data = settleFixedDepositSchema.parse(input);
    const row = await this.findRow(userId, id);
    if (row.settledAt) throw alreadySettled();
    const today = todayInBuenosAires();
    const settledAt = data.date ?? today;
    if (settledAt < row.startDate || settledAt > today) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'La fecha de cobro tiene que estar entre el inicio y hoy',
      );
    }
    const earnings = new Decimal(data.earnings);

    const [claimed] = await this.db
      .update(fixedDeposits)
      .set({
        settledAt,
        settledAmount: new Decimal(row.principal).plus(earnings).toFixed(4),
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(fixedDeposits.id, id),
          eq(fixedDeposits.userId, userId),
          isNull(fixedDeposits.settledAt),
          isNull(fixedDeposits.deletedAt),
        ),
      )
      .returning();
    if (!claimed) throw alreadySettled();

    const created: string[] = [];
    try {
      const base = {
        type: 'income' as const,
        currency: row.currency,
        occurredAt: atBuenosAires(settledAt),
        accountId: row.accountId,
        creditCardId: null,
        categoryId: null,
      };
      const capital = await this.transactions.create(userId, {
        ...base,
        amount: row.principal,
        description: `Cobro plazo fijo${row.label ? ` ${row.label}` : ''}`,
        excludeFromStats: true,
      });
      created.push(capital.id);

      let earningsId: string | null = null;
      if (earnings.gt(0)) {
        const gain = await this.transactions.create(userId, {
          ...base,
          amount: earnings.toFixed(4),
          description: `Ganancia plazo fijo${row.label ? ` ${row.label}` : ''}`,
          excludeFromStats: false,
        });
        earningsId = gain.id;
        created.push(gain.id);
      }

      const [saved] = await this.db
        .update(fixedDeposits)
        .set({
          inflowTransactionId: capital.id,
          earningsTransactionId: earningsId,
          updatedAt: new Date(),
        })
        .where(eq(fixedDeposits.id, id))
        .returning();
      return this.toDto(saved!, await this.context(userId));
    } catch (error) {
      // Si algo falla, no queda ningún movimiento huérfano ni el cobro reservado.
      for (const txId of created) await this.transactions.remove(userId, txId);
      await this.db
        .update(fixedDeposits)
        .set({ settledAt: null, settledAmount: null, updatedAt: new Date() })
        .where(eq(fixedDeposits.id, id));
      throw error;
    }
  }

  /** Borra el plazo fijo y sus movimientos (soft delete). */
  async remove(userId: string, id: string) {
    const row = await this.findRow(userId, id);
    await this.transactions.remove(userId, row.outflowTransactionId);
    if (row.inflowTransactionId) await this.transactions.remove(userId, row.inflowTransactionId);
    if (row.earningsTransactionId)
      await this.transactions.remove(userId, row.earningsTransactionId);
    await this.db
      .update(fixedDeposits)
      .set({ deletedAt: new Date() })
      .where(eq(fixedDeposits.id, id));
  }

  /** Vista previa de un archivo de Santander: no crea nada. */
  async previewImport(
    userId: string,
    file: Buffer,
    fields: unknown,
  ): Promise<FixedDepositImportPreview> {
    const { accountId } = fixedDepositImportFieldsSchema.parse(fields);
    // El banco es el de la cuenta de origen: si no tiene banco o no tiene plantilla, no se importa.
    const listed = (await this.accounts.listAccounts(userId)).find((a) => a.id === accountId);
    if (!listed) throw notFound();
    if (!listed.bankId) {
      throw new DomainError('VALIDATION_ERROR', 'Esta cuenta no tiene banco: cargalo a mano.');
    }
    const bank = await this.banks.assertFixedDepositImport(userId, listed.bankId);
    const parse = FIXED_DEPOSIT_PARSERS[bank.slug ?? ''];
    if (!parse) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Este banco todavía no tiene plantilla de plazos fijos, cargalo a mano.',
      );
    }
    const account = await this.accounts.getPostableAccount(userId, {
      accountId,
      creditCardId: null,
    });
    const rows = await readRows(file);
    const parsed = parse(rows);

    const seen = new Set<string>();
    const existing = await this.loadedFingerprints(userId);
    const out: FixedDepositImportRow[] = parsed.items.map((item) => {
      const print = fingerprintOf({ ...item, accountId: account.accountId });
      const duplicate = existing.has(print) || seen.has(print);
      seen.add(print);
      return { ...item, duplicate };
    });
    return { rows: out, errors: parsed.errors };
  }

  /** Confirma la importación: valida todo de nuevo y solo después crea. Si hay errores, no crea nada. */
  async importFile(userId: string, file: Buffer, fields: unknown) {
    const { accountId } = fixedDepositImportFieldsSchema.parse(fields);
    const preview = await this.previewImport(userId, file, fields);
    if (preview.errors.length > 0) {
      const lines = preview.errors.map((e) => (e.line ? `fila ${e.line}` : 'archivo')).join(', ');
      throw new DomainError(
        'VALIDATION_ERROR',
        `Hay filas que no puedo leer (${lines}). No se creó nada: corregí el archivo y volvé a intentar.`,
      );
    }
    let created = 0;
    for (const row of preview.rows) {
      if (row.duplicate) continue;
      await this.create(userId, {
        accountId,
        label: null,
        principal: row.principal,
        tna: row.tna,
        startDate: row.startDate,
        maturityDate: row.maturityDate,
      });
      created += 1;
    }
    return { created, skipped: preview.rows.length - created };
  }

  // --- internos

  private toDto(row: Row, ctx: Context, today = todayInBuenosAires()): FixedDeposit {
    const account = ctx.accounts.get(row.accountId);
    const bank = account?.bankId ? ctx.banks.get(account.bankId) : undefined;
    const term = {
      principal: row.principal,
      tna: row.tna,
      startDate: row.startDate,
      maturityDate: row.maturityDate,
    };
    const status = statusAt({
      maturityDate: row.maturityDate,
      settledAt: row.settledAt,
      asOf: today,
    });
    const principal = new Decimal(row.principal);
    // interestAt se planta en el vencimiento: sirve igual para vigentes y vencidos.
    const settled = status === 'cobrado';
    const interest = settled
      ? new Decimal(row.settledAmount ?? 0).minus(principal)
      : interestAt({ ...term, asOf: today });
    const value = settled
      ? new Decimal(0)
      : valueAt({ ...term, asOf: today }, ctx.includeAccruedInterest);

    return {
      id: row.id,
      accountId: row.accountId,
      accountName: account?.name ?? 'Cuenta eliminada',
      accountEmoji: account?.emoji ?? '🏦',
      bankId: bank?.id ?? null,
      bankName: bank?.name ?? null,
      bankEmoji: bank?.emoji ?? null,
      currency: row.currency,
      label: row.label,
      principal: principal.toFixed(4),
      tna: new Decimal(row.tna).toFixed(4),
      startDate: row.startDate,
      maturityDate: row.maturityDate,
      status,
      interest: interest.toFixed(4),
      value: value.toFixed(4),
      settledAmount: row.settledAmount,
      settledAt: row.settledAt,
      createdAt: row.createdAt.toISOString(),
    };
  }

  /** Cuentas, bancos y preferencia del usuario, para armar el DTO sin una consulta por plazo fijo. */
  private async context(userId: string): Promise<Context> {
    const [accounts, banks, settings] = await Promise.all([
      this.accounts.listAccounts(userId),
      this.banks.list(userId),
      this.users.getSettings(userId),
    ]);
    return {
      includeAccruedInterest: settings.includeAccruedInterest,
      accounts: new Map(accounts.map((a) => [a.id, a])),
      banks: new Map(banks.map((b) => [b.id, b])),
    };
  }

  private async findRow(userId: string, id: string): Promise<Row> {
    const [row] = await this.db
      .select()
      .from(fixedDeposits)
      .where(
        and(
          eq(fixedDeposits.id, id),
          eq(fixedDeposits.userId, userId),
          isNull(fixedDeposits.deletedAt),
        ),
      );
    if (!row) throw notFound();
    return row;
  }

  private async loadedFingerprints(userId: string) {
    const rows = await this.db
      .select({ fingerprint: fixedDeposits.fingerprint })
      .from(fixedDeposits)
      .where(and(eq(fixedDeposits.userId, userId), isNull(fixedDeposits.deletedAt)));
    return new Set(rows.map((r) => r.fingerprint));
  }

  private async assertNotLoaded(userId: string, fingerprint: string) {
    if ((await this.loadedFingerprints(userId)).has(fingerprint)) {
      throw new DomainError('NAME_TAKEN', 'Ese plazo fijo ya está cargado');
    }
  }
}

/** Filas de la primera hoja del .xlsx. Un archivo que no se puede abrir es un error de validación. */
async function readRows(file: Buffer): Promise<unknown[][]> {
  try {
    const sheets = (await readXlsxFile(file)) as unknown as { data: unknown[][] }[];
    const first = sheets[0];
    if (!first) throw new Error('sin hojas');
    return first.data;
  } catch {
    throw new DomainError(
      'VALIDATION_ERROR',
      'No pude abrir el archivo. Subí un .xlsx de Santander.',
    );
  }
}
