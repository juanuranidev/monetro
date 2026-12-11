import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import { extractText, getDocumentProxy } from 'unpdf';
import { readHeaderTotals } from './domain/statement-header.js';
import {
  ACCOUNT_IMPORT_STATUSES,
  type AccountImportCandidate,
  type AccountImportCard,
  type AccountImportFixedDeposit,
  type AccountImportMovement,
  type AccountImportPreview,
  type AccountImportResult,
  type AccountImportStatus,
  LABELS,
  todayInBuenosAires,
} from '@monetro/shared';
import { z } from 'zod';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi } from '../accounts/index.js';
import { BanksApi } from '../banks/index.js';
import { FixedDepositsApi } from '../fixed-deposits/index.js';
import { TransactionsApi } from '../transactions/index.js';
import { type StatementCard, readSantanderCards } from './domain/santander-card.js';
import { atNoon, readExcelRows } from './domain/read-excel.js';
import { importBalances } from './domain/import-balances.js';
import {
  type MovementRow,
  excludedFromStats,
  readSantanderMovements,
} from './domain/santander-movements.js';
import {
  type StatementFixedDeposit,
  readSantanderStatement,
} from './domain/santander-statement.js';

const statusSchema = z.enum(ACCOUNT_IMPORT_STATUSES).default('pending_review');
const selectedSchema = z.array(z.number().int().min(0));
const targetSchema = z.uuid();

/** Opciones que elige la persona en el modal: a qué cuenta cargar y qué movimientos importar. */
export interface ImportOptions {
  /** Cuenta elegida si el CBU no coincide con ninguna. Null: cuenta nueva. */
  targetAccountId?: unknown;
  /** Índices de los movimientos a importar. Sin valor: los que no son duplicados. */
  selected?: unknown;
}

async function readPdfText(file: Buffer): Promise<string> {
  try {
    const pdf = await getDocumentProxy(new Uint8Array(file));
    const { text } = await extractText(pdf, { mergePages: true });
    // Los dos totales del encabezado salen mezclados en el texto plano: se rearman por posición.
    const page = await pdf.getPage(1);
    const { items } = await page.getTextContent();
    const totals = readHeaderTotals(
      items.flatMap((i) =>
        'str' in i
          ? [{ str: i.str, x: i.transform[4] as number, y: i.transform[5] as number }]
          : [],
      ),
    );
    if (!totals) return text;
    return text.replace(/(Total en pesos Total en d[óo]lares\n)[^\n]*/, `$1${totals}`);
  } catch {
    throw new DomainError(
      'VALIDATION_ERROR',
      'No pude leer el PDF. Subí el resumen de cuenta de Santander.',
    );
  }
}

/** Clave para detectar un movimiento que ya existe: día, tipo, monto y descripción. */
const keyOf = (day: string, type: string, amount: string, description: string) =>
  `${day}|${type}|${new Decimal(amount).toFixed(4)}|${description.trim().toLowerCase()}`;

/** Lo que se crea, calculado a partir de los archivos y de las opciones elegidas. */
interface Plan {
  preview: AccountImportPreview;
  bankId: string;
  /** Cuenta donde se carga (la existente). Null: se crea una cuenta nueva. */
  targetId: string | null;
  /** Solo lo que se crea (sin movimientos no elegidos ni plazos ya cargados). */
  movements: MovementRow[];
  fixedDeposits: StatementFixedDeposit[];
  /** Tarjetas nuevas con sus consumos (las que ya existen no entran). */
  cards: StatementCard[];
  /** Saldo en dólares y cuenta existente en esa moneda (null: no hay saldo en dólares). */
  usdAccount: { balance: string; existingId: string | null } | null;
  initialBalance: string | null;
}

@Injectable()
export class AccountImportApi {
  constructor(
    private readonly accounts: AccountsApi,
    private readonly banks: BanksApi,
    private readonly fixedDeposits: FixedDepositsApi,
    private readonly transactions: TransactionsApi,
  ) {}

  /** Vista previa: lee los archivos y muestra qué se crearía. No escribe nada. */
  async preview(
    userId: string,
    statement: Buffer,
    movements: Buffer | undefined,
    options: ImportOptions,
  ): Promise<AccountImportPreview> {
    return (await this.plan(userId, statement, movements, options)).preview;
  }

  /**
   * Confirma la importación. La API vuelve a leer los archivos; si algo falla a mitad, se borra lo que ya
   * se creó para no dejar una cuenta a medias.
   */
  async apply(
    userId: string,
    statement: Buffer,
    movements: Buffer | undefined,
    status: unknown,
    options: ImportOptions,
  ): Promise<AccountImportResult> {
    const chosen: AccountImportStatus = statusSchema.parse(status);
    const plan = await this.plan(userId, statement, movements, options);

    const created = {
      accountId: null as string | null,
      usdAccountId: null as string | null,
      fixedDeposits: [] as string[],
      cards: [] as string[],
      transactions: [] as string[],
    };
    try {
      let accountId = plan.targetId;
      if (!accountId) {
        const account = await this.accounts.createAccount(userId, {
          name: 'Santander',
          currency: 'ARS',
          initialBalance: plan.initialBalance ?? '0',
          cbu: plan.preview.account.cbu,
          bankId: plan.bankId,
        });
        accountId = account.id;
        created.accountId = account.id;
      }

      if (plan.usdAccount && !plan.usdAccount.existingId) {
        const usd = await this.accounts.createAccount(userId, {
          name: 'Santander dólares',
          currency: 'USD',
          initialBalance: plan.usdAccount.balance,
          bankId: plan.bankId,
        });
        created.usdAccountId = usd.id;
      }

      for (const fd of plan.fixedDeposits) {
        const saved = await this.fixedDeposits.create(userId, {
          accountId,
          label: null,
          principal: fd.principal,
          tna: fd.tna,
          startDate: fd.startDate,
          maturityDate: fd.maturityDate,
        });
        created.fixedDeposits.push(saved.id);
      }

      for (const card of plan.cards) {
        const saved = await this.accounts.createCard(userId, {
          accountId,
          name: `Santander ${LABELS.cardBrand[card.brand]} ${card.lastFour}`,
          brand: card.brand,
          level: card.level,
          lastFour: card.lastFour,
          limit: card.limit,
        });
        created.cards.push(saved.id);
        for (const c of card.consumptions) {
          const tx = await this.transactions.createFromImport(
            userId,
            {
              type: 'expense',
              amount: c.amount,
              currency: c.currency,
              description: c.description,
              occurredAt: new Date(atNoon(c.date)),
              accountId,
              creditCardId: saved.id,
            },
            chosen,
            'statement',
          );
          created.transactions.push(tx.id);
        }
      }

      const movementIds: string[] = [];
      for (const m of plan.movements) {
        const tx = await this.transactions.createFromImport(
          userId,
          {
            type: m.type,
            amount: m.amount,
            currency: 'ARS',
            description: m.description,
            occurredAt: new Date(atNoon(m.date)),
            accountId,
            creditCardId: null,
            // Ver excludedFromStats: los fondos comunes y los envíos a cuentas propias no cuentan.
            excludeFromStats: excludedFromStats(m),
          },
          chosen,
          'statement',
        );
        created.transactions.push(tx.id);
        movementIds.push(tx.id);
      }
      // Transferencias con su otra pata en otra cuenta propia del mismo día (solo si hay una).
      await this.transactions.matchTransfers(userId, movementIds);

      return {
        accountId,
        accountCreated: created.accountId !== null,
        usdAccountCreated: created.usdAccountId !== null,
        movementsCreated: plan.movements.length,
        fixedDepositsCreated: created.fixedDeposits.length,
        cardsCreated: created.cards.length,
      };
    } catch (error) {
      for (const id of created.fixedDeposits.reverse()) {
        await this.fixedDeposits.remove(userId, id).catch(() => undefined);
      }
      for (const id of created.transactions.reverse()) {
        await this.transactions.remove(userId, id).catch(() => undefined);
      }
      for (const id of created.cards.reverse()) {
        await this.accounts.deleteCard(userId, id).catch(() => undefined);
      }
      if (created.usdAccountId)
        await this.accounts.deleteAccount(userId, created.usdAccountId).catch(() => undefined);
      if (created.accountId)
        await this.accounts.deleteAccount(userId, created.accountId).catch(() => undefined);
      throw error;
    }
  }

  private async plan(
    userId: string,
    statementFile: Buffer,
    movementsFile: Buffer | undefined,
    options: ImportOptions,
  ): Promise<Plan> {
    const pdfText = await readPdfText(statementFile);
    const statement = readSantanderStatement(pdfText);
    const statementCards = readSantanderCards(pdfText);
    const excel = movementsFile ? readSantanderMovements(await readExcelRows(movementsFile)) : null;
    if (excel && excel.currency !== 'ARS') {
      throw new DomainError(
        'VALIDATION_ERROR',
        'El resumen en PDF es solo de cuentas en pesos. El Excel de una cuenta en dólares se carga desde la cuenta. No se creó nada.',
      );
    }
    if (excel?.accountNumber && excel.accountNumber !== statement.accountNumber) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'El resumen y el Excel son de cuentas distintas. No se creó nada.',
      );
    }

    const bank = (await this.banks.list(userId)).find((b) => b.slug === 'santander');
    if (!bank)
      throw new DomainError('VALIDATION_ERROR', 'Santander no está en el catálogo de bancos.');

    // Reutiliza la cuenta solo si el CBU coincide. Si no, la persona puede elegir una cuenta del mismo banco.
    const all = await this.accounts.listAccounts(userId);
    const byCbu = all.find((a) => a.cbu === statement.cbu) ?? null;
    const requestedId = options.targetAccountId
      ? targetSchema.parse(options.targetAccountId)
      : null;
    const chosen = byCbu ? null : (all.find((a) => a.id === requestedId) ?? null);
    if (!byCbu && requestedId && !chosen) {
      throw new DomainError('VALIDATION_ERROR', 'La cuenta elegida ya no existe. Elegí otra.');
    }
    if (chosen && (chosen.bankId !== bank.id || chosen.currency !== 'ARS')) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'La cuenta elegida tiene que ser de Santander y en pesos.',
      );
    }
    const target = byCbu ?? chosen;
    const candidates: AccountImportCandidate[] = byCbu
      ? []
      : all
          .filter((a) => a.bankId === bank.id && a.currency === 'ARS')
          .map((a) => ({ id: a.id, name: a.name, cbu: a.cbu }));

    const movements = excel?.movements ?? [];

    // Movimientos que ya están en la cuenta: cada uno existente cubre a uno igual del Excel.
    const existingTx = new Map<string, number>();
    if (target && movements.length > 0) {
      const days = movements.map((m) => m.date).sort();
      const found = await this.transactions.findOnAccount(
        userId,
        target.id,
        `${days[0]}T00:00:00-03:00`,
        `${days[days.length - 1]}T23:59:59-03:00`,
      );
      for (const t of found) {
        const k = keyOf(
          todayInBuenosAires(new Date(t.occurredAt)),
          t.type,
          t.amount,
          t.description,
        );
        existingTx.set(k, (existingTx.get(k) ?? 0) + 1);
      }
    }

    // Plazos fijos ya cargados en la cuenta: mismo inicio, vencimiento, capital y TNA.
    const existingFd = target
      ? (await this.fixedDeposits.list(userId)).filter((fd) => fd.accountId === target.id)
      : [];
    const fdRows: AccountImportFixedDeposit[] = statement.fixedDeposits.map((fd) => ({
      startDate: fd.startDate,
      maturityDate: fd.maturityDate,
      principal: fd.principal,
      tna: fd.tna,
      number: fd.number,
      duplicate: existingFd.some(
        (e) =>
          e.startDate === fd.startDate &&
          e.maturityDate === fd.maturityDate &&
          new Decimal(e.principal).eq(fd.principal) &&
          new Decimal(e.tna).eq(fd.tna),
      ),
    }));

    // Tarjetas: por últimos 4. Si ya existe no se toca (sus consumos entran con el resumen de la tarjeta).
    const cardRows: AccountImportCard[] = [];
    const newCards: StatementCard[] = [];
    for (const card of statementCards) {
      const existing = await this.accounts.findCardByLastFour(userId, card.lastFour);
      if (!existing) newCards.push(card);
      cardRows.push({
        lastFour: card.lastFour,
        brand: card.brand,
        level: card.level,
        limit: card.limit,
        existingId: existing?.id ?? null,
        consumptions: existing ? [] : card.consumptions,
      });
    }

    const picked = selectedSchema.optional().parse(parseList(options.selected));
    const movementRows: AccountImportMovement[] = movements.map((m, index) => {
      const k = keyOf(m.date, m.type, m.amount, m.description);
      const duplicate = (existingTx.get(k) ?? 0) > 0;
      if (duplicate) existingTx.set(k, existingTx.get(k)! - 1);
      // Un plazo fijo constituido aparece en el Excel como salida: la crea la tabla de plazos, no el Excel.
      const coveredByFixedDeposit =
        m.type === 'expense' &&
        /plazo fijo|pzo fijo/i.test(m.description) &&
        statement.fixedDeposits.some(
          (fd) => fd.startDate === m.date && new Decimal(fd.principal).eq(m.amount),
        );
      const selectable = !coveredByFixedDeposit;
      const selected = selectable && (picked ? picked.includes(index) : !duplicate);
      return {
        index,
        date: m.date,
        description: m.description,
        type: m.type,
        amount: m.amount,
        duplicate,
        coveredByFixedDeposit,
        selectable,
        selected,
      };
    });

    const toCreateMovements = movementRows.filter((m) => m.selected);
    const toCreateFd = statement.fixedDeposits.filter((_, i) => !fdRows[i]!.duplicate);

    // Saldo al corte del resumen + movimientos posteriores del Excel (ver domain/import-balances.ts).
    const fdTotal = toCreateFd.reduce((acc, f) => acc.plus(f.principal), new Decimal(0));
    const balances = importBalances({
      bankBalance: statement.balance,
      cutDate: statement.cutDate,
      movements: toCreateMovements,
      fixedDepositsTotal: fdTotal,
    });
    const finalBalance = balances.final.toFixed(4);

    let initialBalance: string | null = null;
    if (!target) {
      const initial = balances.initial;
      if (initial.isNegative()) {
        throw new DomainError(
          'VALIDATION_ERROR',
          'El saldo inicial saldría negativo: cargá la cuenta a mano.',
        );
      }
      initialBalance = initial.toFixed(4);
    }

    // La cuenta de Santander tiene pesos y dólares: si el resumen trae saldo en dólares y todavía no
    // hay una cuenta de Santander en dólares, se crea con ese saldo inicial (sin CBU: es el mismo número).
    const usdBalance = new Decimal(statement.balanceUsd);
    const existingUsd = all.find((a) => a.bankId === bank.id && a.currency === 'USD') ?? null;
    const usdAccount = usdBalance.gt(0)
      ? { balance: usdBalance.toFixed(4), existingId: existingUsd?.id ?? null }
      : null;

    return {
      bankId: bank.id,
      targetId: target?.id ?? null,
      movements: toCreateMovements.map(({ date, description, type, amount }) => ({
        date,
        description,
        type,
        amount,
      })),
      fixedDeposits: toCreateFd,
      cards: newCards,
      usdAccount,
      initialBalance,
      preview: {
        bank: { id: bank.id, name: bank.name },
        account: {
          name: target?.name ?? 'Santander',
          cbu: statement.cbu,
          existingId: target?.id ?? null,
          matchedByCbu: !!byCbu,
          candidates,
          currency: 'ARS',
          bankBalance: statement.balance,
          initialBalance,
          finalBalance: target ? null : finalBalance,
        },
        usdAccount,
        movements: movementRows,
        fixedDeposits: fdRows,
        cards: cardRows,
        counts: {
          movementsToCreate: toCreateMovements.length,
          movementsSkipped: movementRows.length - toCreateMovements.length,
          fixedDepositsToCreate: toCreateFd.length,
          fixedDepositsSkipped: fdRows.length - toCreateFd.length,
        },
      },
    };
  }
}

/** Un campo de formulario puede llegar como JSON en texto o ya como lista. */
function parseList(raw: unknown): unknown {
  if (raw === undefined || raw === null || raw === '') return undefined;
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    throw new DomainError('VALIDATION_ERROR', 'La lista de movimientos elegidos no es válida.');
  }
}
