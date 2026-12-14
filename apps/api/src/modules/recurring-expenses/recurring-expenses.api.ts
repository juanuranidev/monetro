import { Injectable } from '@nestjs/common';
import {
  type CreateRecurringExpenseInput,
  createRecurringExpenseSchema,
  type LinkRecurringPaymentInput,
  linkRecurringPaymentSchema,
  type RecurringCandidate,
  type RecurringExpense,
  type RecurringOccurrence,
  type RecurringPaymentSuggestion,
  type RecurringUpcoming,
  type RegisterRecurringPaymentInput,
  registerRecurringPaymentSchema,
  type UpdateRecurringExpenseInput,
  updateRecurringExpenseSchema,
  todayInBuenosAires,
  type TransactionListItem,
} from '@monetro/shared';
import { and, asc, eq, gte, inArray, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { AccountsApi } from '../accounts/index.js';
import { CategoriesApi } from '../categories/index.js';
import { TransactionsApi } from '../transactions/index.js';
import { detectRecurring } from './domain/detect.js';
import { dueDateIn, isActiveIn, monthIndex, statusOf } from './domain/occurrences.js';
import { fold, suggestPayments } from './domain/matching.js';
import {
  recurringExpenses,
  recurringOccurrences,
} from './infrastructure/recurring-expenses.schema.js';

type ExpenseRow = typeof recurringExpenses.$inferSelect;
type OccurrenceRow = typeof recurringOccurrences.$inferSelect;

const notFound = (what = 'Gasto recurrente no encontrado') => new DomainError('NOT_FOUND', what);
const invalid = (message: string) => new DomainError('VALIDATION_ERROR', message);

const toExpenseDto = (row: ExpenseRow): RecurringExpense => ({
  id: row.id,
  name: row.name,
  amount: row.amount,
  currency: row.currency,
  accountId: row.accountId,
  creditCardId: row.creditCardId,
  categoryId: row.categoryId,
  intervalMonths: row.intervalMonths,
  dayOfMonth: row.dayOfMonth,
  startPeriod: row.startPeriod,
  endPeriod: row.endPeriod,
  matchHint: row.matchHint,
});

/** Medianoche en Buenos Aires: el movimiento cae en el día elegido. */
const atBuenosAires = (date: string) => `${date}T00:00:00-03:00`;

/** Último día del mes "AAAA-MM", para acotar la búsqueda de pagos. */
const lastDayOf = (period: string) => {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0');
};

@Injectable()
export class RecurringExpensesApi {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly accounts: AccountsApi,
    private readonly categories: CategoriesApi,
    private readonly transactions: TransactionsApi,
  ) {}

  async list(userId: string): Promise<RecurringExpense[]> {
    const rows = await this.activeRows(userId);
    return rows.map(toExpenseDto);
  }

  /** Gastos del último año que se repiten con regularidad y todavía no tienen su recurrente. */
  async candidates(userId: string): Promise<RecurringCandidate[]> {
    const today = todayInBuenosAires();
    const from = monthIndex(today.slice(0, 7)) - 12;
    const since = `${Math.floor(from / 12)}-${String((from % 12) + 1).padStart(2, '0')}`;
    const rows: TransactionListItem[] = [];
    for (let offset = 0; ; offset += 100) {
      const page = await this.transactions.list(userId, {
        type: 'expense',
        from: atBuenosAires(`${since}-01`),
        limit: 100,
        offset,
      });
      rows.push(...page.items);
      if (page.items.length < 100) break;
    }
    const found = detectRecurring(
      rows
        // Ni transferencias propias, ni ajustes, ni lo excluido: no son gastos que se paguen.
        .filter((t) => !t.excludeFromStats && !t.transferLinkId && t.source !== 'adjustment')
        .map((t) => ({ ...t, day: todayInBuenosAires(new Date(t.occurredAt)) })),
      today.slice(0, 7),
    );
    const existing = await this.activeRows(userId);
    const used = await this.linkedIds(
      userId,
      found.flatMap((f) => f.transactionIds),
    );
    return found
      .filter(
        ({ transactionIds, ...c }) =>
          !transactionIds.some((id) => used.has(id)) &&
          !existing.some(
            (e) =>
              e.accountId === c.accountId &&
              e.creditCardId === c.creditCardId &&
              (fold(c.name).includes(fold(e.matchHint || e.name)) || fold(e.name) === fold(c.name)),
          ),
      )
      .map(({ transactionIds: _, ...c }) => c);
  }

  /**
   * Lo que toca pagar en `period` ("AAAA-MM"). Genera las ocurrencias que falten (congelando el
   * monto previsto) y marca como pagadas las que tienen un movimiento vigente.
   */
  async occurrences(userId: string, period: string): Promise<RecurringOccurrence[]> {
    const expenses = (await this.activeRows(userId)).filter((e) => isActiveIn(e, period));
    if (expenses.length === 0) return [];
    await this.ensureOccurrences(userId, expenses, period);
    const rows = await this.db
      .select()
      .from(recurringOccurrences)
      .where(
        and(
          eq(recurringOccurrences.userId, userId),
          eq(recurringOccurrences.period, period),
          inArray(
            recurringOccurrences.recurringExpenseId,
            expenses.map((e) => e.id),
          ),
        ),
      );
    const names = new Map(expenses.map((e) => [e.id, e.name]));
    const paid = await this.paidTransactions(userId, rows);
    return rows
      .map((row) => this.toOccurrenceDto(row, names.get(row.recurringExpenseId) ?? '', paid))
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.name.localeCompare(b.name));
  }

  /**
   * Vencimientos sin pagar entre dos fechas (AAAA-MM-DD), con el monto congelado si la ocurrencia ya
   * existe. Los atrasados del mes de `from` salen con su fecha original; meses anteriores no se miran.
   */
  async upcoming(userId: string, from: string, to: string): Promise<RecurringUpcoming[]> {
    const expenses = await this.activeRows(userId);
    const periods: string[] = [];
    for (let i = monthIndex(from.slice(0, 7)); i <= monthIndex(to.slice(0, 7)); i++) {
      periods.push(`${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`);
    }
    if (expenses.length === 0) return [];
    const rows = await this.db
      .select()
      .from(recurringOccurrences)
      .where(
        and(eq(recurringOccurrences.userId, userId), inArray(recurringOccurrences.period, periods)),
      );
    const paid = await this.paidTransactions(userId, rows);
    const byKey = new Map(rows.map((r) => [`${r.recurringExpenseId}|${r.period}`, r]));
    return periods
      .flatMap((period) =>
        expenses.filter((e) => isActiveIn(e, period)).map((e) => ({ e, period })),
      )
      .flatMap(({ e, period }) => {
        const row = byKey.get(`${e.id}|${period}`);
        const dueDate = dueDateIn(period, e.dayOfMonth);
        if (dueDate > to || (row?.transactionId && paid.has(row.transactionId))) return [];
        return [
          {
            id: e.id,
            name: e.name,
            dueDate,
            amount: row?.expectedAmount ?? e.amount,
            currency: row?.currency ?? e.currency,
            accountId: e.accountId,
            creditCardId: e.creditCardId,
          },
        ];
      })
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  }

  /** Crea el movimiento de pago (con la cuenta, tarjeta y categoría del gasto) y lo deja vinculado. */
  async registerPayment(
    userId: string,
    occurrenceId: string,
    input: RegisterRecurringPaymentInput = {},
  ): Promise<RecurringOccurrence> {
    const data = registerRecurringPaymentSchema.parse(input);
    const occurrence = await this.findOccurrence(userId, occurrenceId);
    await this.assertUnpaid(userId, occurrence);
    const expense = await this.findExpense(userId, occurrence.recurringExpenseId);
    const tx = await this.transactions.create(userId, {
      type: 'expense',
      amount: data.amount ?? occurrence.expectedAmount,
      currency: occurrence.currency,
      description: expense.name,
      occurredAt: atBuenosAires(data.occurredAt ?? todayInBuenosAires()),
      accountId: expense.accountId,
      creditCardId: expense.creditCardId,
      categoryId: expense.categoryId,
    });
    await this.setLink(occurrence.id, tx.id, true);
    return this.view(userId, {
      ...occurrence,
      transactionId: tx.id,
      paymentCreatedTransaction: true,
    });
  }

  /** Vincula un movimiento que ya existe: un gasto de la misma cuenta, tarjeta y moneda. */
  async link(
    userId: string,
    occurrenceId: string,
    input: LinkRecurringPaymentInput,
  ): Promise<RecurringOccurrence> {
    const { transactionId } = linkRecurringPaymentSchema.parse(input);
    const occurrence = await this.findOccurrence(userId, occurrenceId);
    await this.assertUnpaid(userId, occurrence);
    const expense = await this.findExpense(userId, occurrence.recurringExpenseId);
    await this.assertLinkable(userId, transactionId, {
      ...expense,
      currency: occurrence.currency,
    });
    await this.setLink(occurrence.id, transactionId);
    return this.view(userId, { ...occurrence, transactionId, paymentCreatedTransaction: false });
  }

  /**
   * Quita el pago: la ocurrencia vuelve a pendiente. Si el movimiento lo creó el propio pago, se
   * borra; si era uno que ya existía y se vinculó, solo se desvincula y el movimiento queda.
   */
  async unlink(userId: string, occurrenceId: string): Promise<RecurringOccurrence> {
    const occurrence = await this.findOccurrence(userId, occurrenceId);
    const { transactionId } = occurrence;
    await this.setLink(occurrence.id, null);
    // Si el movimiento ya estaba borrado (desde Movimientos), no hay nada más que hacer.
    if (
      transactionId &&
      occurrence.paymentCreatedTransaction &&
      (await this.transactions.findActive(userId, [transactionId])).length > 0
    ) {
      await this.transactions.remove(userId, transactionId);
    }
    return this.view(userId, {
      ...occurrence,
      transactionId: null,
      paymentCreatedTransaction: false,
    });
  }

  /** Movimientos del mes, de la cuenta o tarjeta del gasto, que podrían ser su pago. */
  async suggestions(userId: string, occurrenceId: string): Promise<RecurringPaymentSuggestion[]> {
    const occurrence = await this.findOccurrence(userId, occurrenceId);
    const expense = await this.findExpense(userId, occurrence.recurringExpenseId);
    const page = await this.transactions.list(userId, {
      accountId: expense.accountId,
      type: 'expense',
      ...(expense.creditCardId ? { creditCardId: expense.creditCardId } : { card: 'none' }),
      from: atBuenosAires(`${occurrence.period}-01`),
      to: `${occurrence.period}-${lastDayOf(occurrence.period)}T23:59:59-03:00`,
      limit: 100,
    });
    const candidates = page.items.filter((c) => c.currency === occurrence.currency);
    // Un movimiento ya usado para otro vencimiento no se sugiere.
    const used = await this.linkedIds(
      userId,
      candidates.map((c) => c.id),
    );
    return suggestPayments(
      { expectedAmount: occurrence.expectedAmount, matchHint: expense.matchHint },
      candidates
        .filter((c) => !used.has(c.id))
        .map((c) => ({
          transactionId: c.id,
          description: c.description,
          amount: c.amount,
          currency: c.currency,
          occurredAt: todayInBuenosAires(new Date(c.occurredAt)),
        })),
    );
  }

  async create(userId: string, input: CreateRecurringExpenseInput): Promise<RecurringExpense> {
    const data = createRecurringExpenseSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, data);
    await this.assertCategory(userId, data.categoryId);
    const currency = account.creditCardId ? (data.currency ?? account.currency) : account.currency;
    const source = data.fromTransactionId
      ? await this.assertLinkable(userId, data.fromTransactionId, { ...account, currency })
      : null;
    const [row] = await this.db
      .insert(recurringExpenses)
      .values({
        id: uuidv7(),
        userId,
        name: data.name,
        amount: data.amount,
        currency,
        accountId: account.accountId,
        creditCardId: account.creditCardId,
        intervalMonths: data.intervalMonths,
        categoryId: data.categoryId,
        dayOfMonth: data.dayOfMonth,
        startPeriod: data.startPeriod,
        endPeriod: data.endPeriod,
        matchHint: data.matchHint,
      })
      .returning();
    // El gasto del que salió ya está pagado: sin esto, su mes aparecería como pendiente.
    const period = source && todayInBuenosAires(new Date(source.occurredAt)).slice(0, 7);
    if (source && period && isActiveIn(row!, period)) {
      await this.ensureOccurrences(userId, [row!], period);
      const [occurrence] = await this.db
        .select({ id: recurringOccurrences.id })
        .from(recurringOccurrences)
        .where(
          and(
            eq(recurringOccurrences.recurringExpenseId, row!.id),
            eq(recurringOccurrences.period, period),
          ),
        );
      await this.setLink(occurrence!.id, source.id);
    }
    return toExpenseDto(row!);
  }

  async update(
    userId: string,
    id: string,
    input: UpdateRecurringExpenseInput,
  ): Promise<RecurringExpense> {
    const current = await this.findExpense(userId, id);
    const { applyToFuture, ...data } = updateRecurringExpenseSchema.parse(input);
    const merged = {
      startPeriod: data.startPeriod ?? current.startPeriod,
      endPeriod: data.endPeriod === undefined ? current.endPeriod : data.endPeriod,
    };
    if (merged.endPeriod !== null && merged.endPeriod < merged.startPeriod) {
      throw invalid('La vigencia tiene que terminar después de que empieza');
    }
    // La tarjeta es de una cuenta: cambiar de cuenta sin decir nada de la tarjeta la saca.
    const accountId = data.accountId ?? current.accountId;
    const creditCardId =
      data.creditCardId !== undefined
        ? data.creditCardId
        : accountId === current.accountId
          ? current.creditCardId
          : null;
    // Sin tarjeta, la moneda la sigue la cuenta.
    const account =
      accountId !== current.accountId ||
      creditCardId !== current.creditCardId ||
      (data.currency && data.currency !== current.currency)
        ? await this.accounts.getPostableAccount(userId, { accountId, creditCardId })
        : null;
    if (data.categoryId !== undefined) await this.assertCategory(userId, data.categoryId);

    const [row] = await this.db
      .update(recurringExpenses)
      .set({
        ...(data.name !== undefined && { name: data.name }),
        ...(data.amount !== undefined && { amount: data.amount }),
        ...(data.dayOfMonth !== undefined && { dayOfMonth: data.dayOfMonth }),
        ...(data.categoryId !== undefined && { categoryId: data.categoryId }),
        ...(data.matchHint !== undefined && { matchHint: data.matchHint }),
        ...(account && {
          accountId: account.accountId,
          creditCardId: account.creditCardId,
          currency: account.creditCardId ? (data.currency ?? current.currency) : account.currency,
        }),
        ...(data.intervalMonths !== undefined && { intervalMonths: data.intervalMonths }),
        startPeriod: merged.startPeriod,
        endPeriod: merged.endPeriod,
        updatedAt: new Date(),
      })
      .where(eq(recurringExpenses.id, current.id))
      .returning();
    if (applyToFuture) await this.applyToPendingFuture(userId, row!);
    return toExpenseDto(row!);
  }

  /** Vencimientos de este gasto desde el mes actual que todavía no se pagaron. */
  async pendingFutureCount(userId: string, id: string): Promise<{ count: number }> {
    await this.findExpense(userId, id);
    const rows = await this.db
      .select({ id: recurringOccurrences.id })
      .from(recurringOccurrences)
      .where(
        and(
          eq(recurringOccurrences.userId, userId),
          eq(recurringOccurrences.recurringExpenseId, id),
          gte(recurringOccurrences.period, todayInBuenosAires().slice(0, 7)),
          isNull(recurringOccurrences.transactionId),
        ),
      );
    return { count: rows.length };
  }

  /**
   * Lleva monto, moneda y día a los vencimientos de este mes en adelante que no se pagaron. Los meses
   * pasados y los pagados no se tocan: el movimiento real ya es otra cosa.
   */
  private async applyToPendingFuture(userId: string, expense: ExpenseRow) {
    const rows = await this.db
      .select()
      .from(recurringOccurrences)
      .where(
        and(
          eq(recurringOccurrences.userId, userId),
          eq(recurringOccurrences.recurringExpenseId, expense.id),
          gte(recurringOccurrences.period, todayInBuenosAires().slice(0, 7)),
          isNull(recurringOccurrences.transactionId),
        ),
      );
    for (const row of rows) {
      await this.db
        .update(recurringOccurrences)
        .set({
          expectedAmount: expense.amount,
          currency: expense.currency,
          dueDate: dueDateIn(row.period, expense.dayOfMonth),
          updatedAt: new Date(),
        })
        .where(eq(recurringOccurrences.id, row.id));
    }
  }

  async remove(userId: string, id: string): Promise<void> {
    await this.findExpense(userId, id);
    await this.db
      .update(recurringExpenses)
      .set({ deletedAt: new Date() })
      .where(eq(recurringExpenses.id, id));
  }

  /** Un movimiento puede pagar este gasto: mismo tipo, cuenta, tarjeta y moneda, y todavía libre. */
  private async assertLinkable(
    userId: string,
    transactionId: string,
    expense: { accountId: string; creditCardId: string | null; currency: string },
  ) {
    const [tx] = await this.transactions.findActive(userId, [transactionId]);
    if (!tx) throw notFound('Movimiento no encontrado');
    if (tx.type !== 'expense') throw invalid('Solo se puede vincular un gasto');
    if (tx.accountId !== expense.accountId || tx.creditCardId !== expense.creditCardId) {
      throw invalid('El movimiento sale de otra cuenta o tarjeta que la del gasto recurrente');
    }
    if (tx.currency !== expense.currency) {
      throw invalid('El movimiento está en otra moneda que el gasto recurrente');
    }
    if ((await this.linkedIds(userId, [transactionId])).size > 0) {
      throw invalid('Ese movimiento ya paga otro gasto recurrente');
    }
    return tx;
  }

  private activeRows(userId: string) {
    return this.db
      .select()
      .from(recurringExpenses)
      .where(and(eq(recurringExpenses.userId, userId), isNull(recurringExpenses.deletedAt)))
      .orderBy(asc(recurringExpenses.dayOfMonth), asc(recurringExpenses.name));
  }

  private async findExpense(userId: string, id: string): Promise<ExpenseRow> {
    const [row] = await this.db
      .select()
      .from(recurringExpenses)
      .where(
        and(
          eq(recurringExpenses.id, id),
          eq(recurringExpenses.userId, userId),
          isNull(recurringExpenses.deletedAt),
        ),
      );
    if (!row) throw notFound();
    return row;
  }

  private async findOccurrence(userId: string, id: string): Promise<OccurrenceRow> {
    const [row] = await this.db
      .select()
      .from(recurringOccurrences)
      .where(and(eq(recurringOccurrences.id, id), eq(recurringOccurrences.userId, userId)));
    if (!row) throw notFound('Vencimiento no encontrado');
    return row;
  }

  /** Crea las ocurrencias del mes que todavía no existen, con el monto previsto de hoy. */
  private async ensureOccurrences(userId: string, expenses: ExpenseRow[], period: string) {
    if (expenses.length === 0) return;
    await this.db
      .insert(recurringOccurrences)
      .values(
        expenses.map((e) => ({
          id: uuidv7(),
          userId,
          recurringExpenseId: e.id,
          period,
          dueDate: dueDateIn(period, e.dayOfMonth),
          expectedAmount: e.amount,
          currency: e.currency,
        })),
      )
      .onConflictDoNothing();
  }

  /** Movimientos vigentes vinculados a estas ocurrencias. Un movimiento borrado no cuenta como pago. */
  private async paidTransactions(userId: string, rows: OccurrenceRow[]) {
    const ids = rows.map((r) => r.transactionId).filter((id): id is string => !!id);
    const active = await this.transactions.findActive(userId, ids);
    return new Map(active.map((tx) => [tx.id, tx]));
  }

  private async linkedIds(userId: string, transactionIds: string[]) {
    if (transactionIds.length === 0) return new Set<string>();
    const rows = await this.db
      .select({ transactionId: recurringOccurrences.transactionId })
      .from(recurringOccurrences)
      .where(
        and(
          eq(recurringOccurrences.userId, userId),
          inArray(recurringOccurrences.transactionId, transactionIds),
        ),
      );
    return new Set(rows.map((r) => r.transactionId).filter((id): id is string => !!id));
  }

  private async assertUnpaid(userId: string, occurrence: OccurrenceRow) {
    if (!occurrence.transactionId) return;
    const paid = await this.paidTransactions(userId, [occurrence]);
    if (paid.has(occurrence.transactionId)) throw invalid('Este vencimiento ya está pagado');
  }

  /** `created`: el movimiento lo creó el propio pago (y no era uno existente que se vinculó). */
  private async setLink(occurrenceId: string, transactionId: string | null, created = false) {
    await this.db
      .update(recurringOccurrences)
      .set({
        transactionId,
        paymentCreatedTransaction: transactionId !== null && created,
        updatedAt: new Date(),
      })
      .where(eq(recurringOccurrences.id, occurrenceId));
  }

  /** Vista de una ocurrencia que ya tiene su fila; la vuelve a leer para que el estado sea el real. */
  private async view(userId: string, row: OccurrenceRow): Promise<RecurringOccurrence> {
    const expense = await this.findExpense(userId, row.recurringExpenseId);
    const paid = await this.paidTransactions(userId, [row]);
    return this.toOccurrenceDto(row, expense.name, paid);
  }

  private toOccurrenceDto(
    row: OccurrenceRow,
    name: string,
    paid: Map<string, { id: string; amount: string }>,
  ): RecurringOccurrence {
    const tx = row.transactionId ? paid.get(row.transactionId) : undefined;
    const today = todayInBuenosAires();
    return {
      id: row.id,
      recurringExpenseId: row.recurringExpenseId,
      name,
      period: row.period,
      dueDate: row.dueDate,
      amount: row.expectedAmount,
      currency: row.currency,
      status: tx ? 'paid' : statusOf(row.dueDate, today),
      transactionId: tx?.id ?? null,
      paymentCreatedTransaction: !!tx && row.paymentCreatedTransaction,
      paidAmount: tx?.amount ?? null,
    };
  }

  private async assertCategory(userId: string, categoryId: string | null) {
    if (categoryId) await this.categories.assertOwned(userId, categoryId);
  }
}
