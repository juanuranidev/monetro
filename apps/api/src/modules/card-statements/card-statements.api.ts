import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import readXlsxFile from 'read-excel-file/node';
import { z } from 'zod';
import {
  type ApplyStatementResult,
  type ImportRange,
  inRange,
  type StatementOperation,
  type StatementPreview,
} from '@monetro/shared';
import { DomainError } from '../../common/domain-error.js';
import { parseImportRange } from '../../common/import-range.js';
import { AccountsApi } from '../accounts/index.js';
import { TransactionsApi } from '../transactions/index.js';
import { planStatement } from './domain/plan.js';
import { type ReadStatement, readStatement } from './domain/statement-reader.js';

/** Mediodía en Buenos Aires: un consumo del resumen cae en su día sin depender de la zona horaria. */
const atNoon = (day: string) => new Date(`${day}T12:00:00-03:00`);

const removeIdsSchema = z.array(z.uuid());

async function readRows(file: Buffer): Promise<unknown[][]> {
  try {
    const sheets = (await readXlsxFile(file)) as unknown as { data: unknown[][] }[];
    const first = sheets[0];
    if (!first) throw new Error('sin hojas');
    return first.data;
  } catch {
    throw new DomainError(
      'VALIDATION_ERROR',
      'No pude abrir el archivo. Subí el Excel del resumen.',
    );
  }
}

/** Lee el campo `removeIds` del formulario: un JSON con los ids de los movimientos a borrar. */
export function parseRemoveIds(raw: unknown): string[] {
  if (raw === undefined || raw === null || raw === '') return [];
  try {
    return removeIdsSchema.parse(typeof raw === 'string' ? JSON.parse(raw) : raw);
  } catch {
    throw new DomainError('VALIDATION_ERROR', 'La lista de movimientos a borrar no es válida');
  }
}

/** Un pago del resumen se identifica por fecha y monto. */
export const paymentKey = (p: { occurredAt: string; amount: string }) =>
  `${p.occurredAt}|${p.amount}`;

/** Un pago de tarjeta se relaciona con un movimiento de la cuenta con ese monto hasta N días antes o después. */
const PAYMENT_WINDOW_DAYS = 5;
const DAY_MS = 86_400_000;

@Injectable()
export class CardStatementsApi {
  constructor(
    private readonly accounts: AccountsApi,
    private readonly transactions: TransactionsApi,
  ) {}

  /** Lee el resumen y dice qué agregaría, corregiría o marcaría. No escribe nada. */
  async preview(userId: string, file: Buffer, rawRange?: unknown): Promise<StatementPreview> {
    const range = parseImportRange(rawRange);
    const { read, card, ops, payments, warnings, canApply, outOfRange } = await this.build(
      userId,
      file,
      range,
    );
    return {
      range,
      outOfRange,
      card: { id: card.id, name: card.name, lastFour: read.lastFour, brand: card.brand },
      statement: {
        closingDate: read.closingDate,
        dueDate: read.dueDate,
        cardTotalPesos: read.cardTotalPesos,
        readTotalPesos: read.readTotalPesos,
        totalPayable: read.totalPayable,
      },
      warnings,
      canApply,
      payments,
      operations: ops,
    };
  }

  /**
   * Aplica el resumen: agrega lo que falta, corrige lo que difiere, crea el pago si no existe y
   * guarda los días de cierre y vencimiento. Lo que el resumen no trae se marca como pendiente;
   * solo se borra lo que el usuario eligió en `removeIds`.
   */
  async apply(
    userId: string,
    file: Buffer,
    removeIds: string[],
    createPayments: string[] = [],
    rawRange?: unknown,
  ): Promise<ApplyStatementResult> {
    const range = parseImportRange(rawRange);
    const built = await this.build(userId, file, range);
    if (!built.canApply) {
      throw new DomainError('VALIDATION_ERROR', built.warnings.join('. '));
    }
    const { read, card, ops, payments, payable } = built;
    const result: ApplyStatementResult = {
      added: 0,
      updated: 0,
      markedPending: 0,
      deleted: 0,
      payments: 0,
      closingDay: Number(read.closingDate.slice(8, 10)),
      dueDay: Number(read.dueDate.slice(8, 10)),
    };

    for (const op of ops) {
      await this.applyOperation(userId, card, op, removeIds, result);
    }
    for (const p of payments) {
      // El pago sin movimiento no se crea solo: se crea si el usuario lo marcó al revisar.
      if (p.exists || !payable || !createPayments.includes(paymentKey(p))) continue;
      await this.transactions.createFromImport(
        userId,
        {
          type: 'expense',
          amount: p.amount,
          currency: 'ARS',
          description: `Pago de tarjeta ${card.name}`,
          occurredAt: atNoon(p.occurredAt),
          accountId: card.accountId,
          creditCardId: null,
        },
        'confirmed',
        'statement',
      );
      result.payments++;
    }
    await this.accounts.setStatementDays(userId, card.id, {
      closingDay: result.closingDay,
      dueDay: result.dueDay,
    });
    return result;
  }

  private async applyOperation(
    userId: string,
    card: { id: string; accountId: string },
    op: StatementOperation,
    removeIds: string[],
    result: ApplyStatementResult,
  ) {
    if (op.kind === 'add' && op.line) {
      await this.transactions.createFromImport(
        userId,
        {
          type: op.line.type,
          amount: op.line.amount,
          currency: op.line.currency,
          description: op.line.description,
          occurredAt: atNoon(op.line.occurredAt),
          accountId: card.accountId,
          creditCardId: card.id,
        },
        'confirmed',
        'statement',
      );
      result.added++;
    } else if (op.kind === 'update' && op.line && op.transactionId) {
      const changes: Record<string, unknown> = { status: 'confirmed' };
      if (op.changes.includes('monto')) changes.amount = op.line.amount;
      if (op.changes.includes('descripción')) changes.description = op.line.description;
      if (op.changes.includes('fecha'))
        changes.occurredAt = atNoon(op.line.occurredAt).toISOString();
      await this.transactions.update(userId, op.transactionId, changes);
      result.updated++;
    } else if (op.kind === 'missing' && op.transactionId) {
      if (removeIds.includes(op.transactionId)) {
        await this.transactions.remove(userId, op.transactionId);
        result.deleted++;
      } else if (!op.alreadyPending) {
        await this.transactions.update(userId, op.transactionId, { status: 'pending_review' });
        result.markedPending++;
      }
    }
  }

  /** Todo lo que necesitan la vista previa y la aplicación. Acá no se escribe nada. */
  private async build(userId: string, file: Buffer, range: ImportRange) {
    const read: ReadStatement = readStatement(await readRows(file));
    const card = (await this.accounts.listCards(userId)).find((c) => c.lastFour === read.lastFour);
    if (!card) {
      throw new DomainError('NOT_FOUND', `No tenés una tarjeta terminada en ${read.lastFour}`);
    }
    const warnings: string[] = [];
    // Período del resumen: desde su primer consumo hasta el cierre. Si no se cruza con el período elegido, no hay nada que importar.
    const firstLine = read.lines.map((l) => l.occurredAt).sort()[0];
    const overlaps =
      !firstLine ||
      ((range.to === null || firstLine <= range.to) &&
        (range.from === null || read.closingDate >= range.from));
    if (!overlaps) {
      warnings.push('El resumen no tiene consumos en el período elegido. No se creó nada.');
    }
    // Si la marca no coincide, la tarjeta guardada no es la del resumen: no se aplica nada.
    const canApply = card.brand === read.brand && overlaps;
    if (!canApply) {
      warnings.push(
        `La marca no coincide: el resumen es ${read.brand} y la tarjeta guardada es ${card.brand}`,
      );
    }
    if (!new Decimal(read.readTotalPesos).equals(new Decimal(read.cardTotalPesos))) {
      warnings.push(
        `Los consumos leídos suman ${read.readTotalPesos} y el total del resumen dice ${read.cardTotalPesos}`,
      );
    }
    const account = (await this.accounts.listAccounts(userId)).find((a) => a.id === card.accountId);
    const payable = account?.currency === 'ARS';

    const ctx = await this.transactions.listForStatement(userId, card.id, card.accountId);
    const ops = planStatement(read.lines, ctx.card, read.closingDate, range);
    const inScopePayments = read.payments.filter((p) => inRange(p.occurredAt, range));
    const outOfRange =
      read.lines.filter((l) => !inRange(l.occurredAt, range)).length +
      (read.payments.length - inScopePayments.length);
    const payments = inScopePayments.map((p) => ({
      amount: p.amount,
      occurredAt: p.occurredAt,
      exists: ctx.account.some(
        (t) =>
          t.type === 'expense' &&
          t.currency === 'ARS' &&
          Math.abs(Date.parse(t.day) - Date.parse(p.occurredAt)) <= PAYMENT_WINDOW_DAYS * DAY_MS &&
          new Decimal(t.amount).equals(new Decimal(p.amount)),
      ),
    }));
    if (payments.some((p) => !p.exists) && !payable) {
      warnings.push(
        'La cuenta de la tarjeta no es en pesos: el pago del resumen no se puede crear',
      );
    }
    return { read, card, ops, payments, warnings, canApply, payable, outOfRange };
  }
}
