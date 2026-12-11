import { Injectable } from '@nestjs/common';
import type { AppliedRule, ListTransactionsQuery } from '@monetro/shared';
import {
  type AnyColumn,
  and,
  desc,
  eq,
  getTableColumns,
  gte,
  ilike,
  inArray,
  isNotNull,
  isNull,
  or,
  lte,
  ne,
  not,
  sql,
} from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';
import { type Db, InjectDb } from '../../../database/database.module.js';
import { Money } from '../domain/money.js';
import { Transaction } from '../domain/transaction.js';
import { transactions, transferMatchDismissals } from './transactions.schema.js';

/** El texto como monto, escrito a la argentina ("$ 185.000", "4,99") o con punto. Null si no lo es. */
const asAmount = (q: string) => {
  const v = q.replace(/^(us)?\$/i, '').trim();
  const n = v.includes(',')
    ? v.replaceAll('.', '').replace(',', '.')
    : /^\d{1,3}(\.\d{3})+$/.test(v)
      ? v.replaceAll('.', '')
      : v;
  return /^\d+(\.\d*)?$/.test(n) ? n : null;
};

/** El buscador: la descripción contiene el texto o, si es un número, el monto empieza así. */
const searchFor = (q: string) => {
  const byText = ilike(transactions.description, `%${escapeLike(q)}%`);
  const amount = asAmount(q);
  return amount ? or(byText, sql`${transactions.amount}::text like ${`${amount}%`}`) : byText;
};

// Tope de filas cuando el listado no pide página (el dashboard y otros lo usan completo).
const LIST_LIMIT = 1000;

const toEntity = (row: typeof transactions.$inferSelect) =>
  Transaction.restore({ ...row, money: Money.of(row.amount, row.currency) });

const toRow = (tx: Transaction) => {
  const { money, ...rest } = tx.snapshot;
  return { ...rest, amount: money.toString(), currency: money.currency };
};

// Escapa los comodines de LIKE para que el texto buscado se compare literal.
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (match) => `\\${match}`);

@Injectable()
export class TransactionsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  /**
   * Filtros del listado. Los movimientos borrados nunca entran, ni los de una cuenta borrada (aunque
   * algunos quedaron de antes de que el borrado de cuenta los marcara).
   */
  private filter(userId: string, query: ListTransactionsQuery) {
    return and(
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
      this.accountActive,
      query.from ? gte(transactions.occurredAt, new Date(query.from)) : undefined,
      query.to ? lte(transactions.occurredAt, new Date(query.to)) : undefined,
      query.accountId ? eq(transactions.accountId, query.accountId) : undefined,
      query.status ? eq(transactions.status, query.status) : undefined,
      query.type ? eq(transactions.type, query.type) : undefined,
      query.q ? searchFor(query.q) : undefined,
      query.creditCardId ? eq(transactions.creditCardId, query.creditCardId) : undefined,
      query.card === 'none' ? isNull(transactions.creditCardId) : undefined,
      query.card === 'some' ? isNotNull(transactions.creditCardId) : undefined,
      query.stats === 'counted' ? this.countsInStats() : undefined,
      query.stats === 'excluded' ? not(this.countsInStats()) : undefined,
      query.categoryId === 'none' ? isNull(transactions.categoryId) : undefined,
      query.categoryId && query.categoryId !== 'none'
        ? eq(transactions.categoryId, query.categoryId)
        : undefined,
      query.transfer === 'only' ? isNotNull(transactions.transferLinkId) : undefined,
      query.transfer === 'none' ? isNull(transactions.transferLinkId) : undefined,
    );
  }

  /**
   * Saldo de la cuenta después de cada movimiento: saldo inicial + confirmados sin tarjeta hasta
   * ese movimiento (incluido, en el orden del listado). Solo tiene sentido para una cuenta.
   */
  private balanceAfter(query: ListTransactionsQuery) {
    if (!query.accountId || query.card === 'some' || query.creditCardId) {
      return sql<string | null>`null`;
    }
    return sql<string | null>`(
      select (a.initial_balance + coalesce(sum(
        case when o.type = 'income' then o.amount else -o.amount end
      ), 0))::text
      from accounts a
      left join transactions o
        on o.account_id = a.id
       and o.deleted_at is null
       and o.status = 'confirmed'
       and o.credit_card_id is null
       and (o.occurred_at, o.id) <= ("transactions"."occurred_at", "transactions"."id")
      where a.id = ${query.accountId}
      group by a.initial_balance
    )`;
  }

  async list(userId: string, query: ListTransactionsQuery) {
    const rows = await this.db
      .select({
        ...getTableColumns(transactions),
        balanceAfter: this.balanceAfter(query),
        accountExcluded: this.accountExcluded,
      })
      .from(transactions)
      .where(this.filter(userId, query))
      .orderBy(desc(transactions.occurredAt), desc(transactions.id))
      .limit(query.limit ?? LIST_LIMIT)
      .offset(query.offset ?? 0);
    return rows.map(({ balanceAfter, accountExcluded, ...row }) => ({
      tx: toEntity(row),
      balanceAfter,
      accountExcluded,
    }));
  }

  async count(userId: string, query: ListTransactionsQuery) {
    const [row] = await this.db
      .select({ total: sql<number>`count(*)::int` })
      .from(transactions)
      .where(this.filter(userId, query));
    return row?.total ?? 0;
  }

  /** La cuenta del movimiento sigue vigente (no borrada). */
  private readonly accountActive = sql`exists (
    select 1 from accounts a
    where a.id = ${transactions.accountId} and a.deleted_at is null
  )`;

  /** Si la cuenta del movimiento está excluida de estadísticas (la tabla de cuentas es de otro módulo). */
  private readonly accountExcluded = sql<boolean>`exists (
    select 1 from accounts a
    where a.id = ${transactions.accountId} and a.exclude_from_stats
  )`;

  /** Ni el movimiento ni su cuenta están excluidos de estadísticas. */
  private countsInStats() {
    return and(eq(transactions.excludeFromStats, false), sql`not ${this.accountExcluded}`)!;
  }

  /**
   * Qué del filtro suma en los totales: los confirmados que cuentan en estadísticas. Si el filtro
   * pide otro estado o solo los excluidos, suman esos (si no, la franja daría siempre 0).
   */
  private summed(userId: string, query: ListTransactionsQuery) {
    return and(
      this.filter(userId, query),
      eq(transactions.status, query.status ?? 'confirmed'),
      query.stats === 'excluded' ? undefined : this.countsInStats(),
    );
  }

  /**
   * Movimientos que suman a los totales (mismos criterios que `totals`), sin paginar. Se usan para
   * pasarlos a USD: el dólar de cada día sale de la fecha de cada uno.
   */
  async countedRows(userId: string, query: ListTransactionsQuery) {
    return this.db
      .select({
        amount: transactions.amount,
        currency: transactions.currency,
        type: transactions.type,
        occurredAt: transactions.occurredAt,
      })
      .from(transactions)
      .where(this.summed(userId, query));
  }

  /** Totales por moneda de todo el filtro (ver `summed`). */
  async totals(userId: string, query: ListTransactionsQuery) {
    return this.db
      .select({
        currency: transactions.currency,
        income: sql<string>`coalesce(sum(${transactions.amount}) filter (where ${transactions.type} = 'income'), 0)::text`,
        expense: sql<string>`coalesce(sum(${transactions.amount}) filter (where ${transactions.type} = 'expense'), 0)::text`,
      })
      .from(transactions)
      .where(this.summed(userId, query))
      .groupBy(transactions.currency);
  }

  /** Ingresos menos gastos confirmados sin tarjeta de la cuenta: lo que la cuenta movió desde su saldo inicial. */
  async movedBy(userId: string, accountId: string) {
    const [row] = await this.db
      .select({
        net: sql<string>`coalesce(sum(case when ${transactions.type} = 'income' then ${transactions.amount} else -${transactions.amount} end), 0)::text`,
      })
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.accountId, accountId),
          eq(transactions.status, 'confirmed'),
          isNull(transactions.creditCardId),
          isNull(transactions.deletedAt),
        ),
      );
    return row?.net ?? '0';
  }

  async listAll(userId: string) {
    const rows = await this.db
      .select()
      .from(transactions)
      .where(and(eq(transactions.userId, userId), isNull(transactions.deletedAt)));
    return rows.map(toEntity);
  }

  /** Cambia campos que no afectan las invariantes del movimiento (categoría, exclusión, descripción). */
  async patch(
    userId: string,
    id: string,
    change: {
      categoryId?: string;
      excludeFromStats?: boolean;
      description?: string;
      appliedRules?: AppliedRule[];
    },
  ) {
    await this.db
      .update(transactions)
      .set({ ...change, updatedAt: new Date() })
      .where(this.owned(userId, id));
  }

  /** Movimientos del usuario que siguen vigentes (no borrados) entre `ids`. */
  async findActive(userId: string, ids: string[]) {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          inArray(transactions.id, ids),
          isNull(transactions.deletedAt),
        ),
      );
    return rows.map(toEntity);
  }

  async find(userId: string, id: string) {
    const [row] = await this.db.select().from(transactions).where(this.owned(userId, id));
    return row && toEntity(row);
  }

  /** Las patas de un vínculo de transferencia del usuario (normalmente dos). */
  async findByTransferLink(userId: string, linkId: string) {
    const rows = await this.db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.transferLinkId, linkId),
          isNull(transactions.deletedAt),
        ),
      );
    return rows.map(toEntity);
  }

  /**
   * Pares ingreso/gasto que podrían ser las dos patas de una transferencia: cuentas propias distintas
   * y vigentes, mismo monto y moneda, sin tarjeta, sin vínculo y a lo sumo `days` días de diferencia
   * (en Argentina). Los descartados por el usuario no vuelven.
   */
  async findTransferPairs(userId: string, days: number, limit = 500) {
    const i = alias(transactions, 'i');
    const e = alias(transactions, 'e');
    const day = (col: AnyColumn) => sql`(timezone('America/Argentina/Buenos_Aires', ${col}))::date`;
    const live = (
      t: Record<
        'userId' | 'deletedAt' | 'creditCardId' | 'transferLinkId' | 'accountId',
        AnyColumn
      >,
    ) =>
      and(
        eq(t.userId, userId),
        isNull(t.deletedAt),
        isNull(t.creditCardId),
        isNull(t.transferLinkId),
        sql`exists (select 1 from accounts a where a.id = ${t.accountId} and a.deleted_at is null)`,
      );
    const rows = await this.db
      .select({ income: i, expense: e })
      .from(i)
      .innerJoin(
        e,
        and(
          eq(e.amount, i.amount),
          eq(e.currency, i.currency),
          ne(e.accountId, i.accountId),
          sql`abs(${day(i.occurredAt)} - ${day(e.occurredAt)}) <= ${days}::int`,
        ),
      )
      .where(
        and(
          eq(i.type, 'income'),
          eq(e.type, 'expense'),
          live(i),
          live(e),
          sql`not exists (select 1 from transfer_match_dismissals d where d.income_id = ${i.id} and d.expense_id = ${e.id})`,
        ),
      )
      .orderBy(desc(i.occurredAt), i.id, e.id)
      .limit(limit);
    return rows.map((r) => ({ income: toEntity(r.income), expense: toEntity(r.expense) }));
  }

  /** Descarta un par: no vuelve a aparecer entre las sugerencias. */
  async dismissTransferPair(userId: string, incomeId: string, expenseId: string) {
    await this.db
      .insert(transferMatchDismissals)
      .values({ userId, incomeId, expenseId })
      .onConflictDoNothing();
  }

  async insert(tx: Transaction) {
    await this.db.insert(transactions).values(toRow(tx));
  }

  /** Varios movimientos en una sola sentencia: una transferencia entre cuentas se guarda entera o no se guarda. */
  async insertAll(list: Transaction[]) {
    await this.db.insert(transactions).values(list.map(toRow));
  }

  /**
   * Guarda un movimiento. Si `propagate` viene, las demás patas de su vínculo reciben la misma categoría
   * en la misma transacción de base: o se guarda todo, o no se guarda nada.
   */
  async update(tx: Transaction, propagate?: { linkId: string; categoryId: string | null }) {
    const { id, userId, ...row } = toRow(tx);
    await this.db.transaction(async (trx) => {
      await trx
        .update(transactions)
        .set({ ...row, updatedAt: new Date() })
        .where(this.owned(userId, id));
      if (!propagate) return;
      await trx
        .update(transactions)
        .set({ categoryId: propagate.categoryId, updatedAt: new Date() })
        .where(
          and(
            eq(transactions.userId, userId),
            eq(transactions.transferLinkId, propagate.linkId),
            ne(transactions.id, id),
            isNull(transactions.deletedAt),
          ),
        );
    });
  }

  /** Movimientos vigentes de una cuenta, con o sin tarjeta. */
  async listOfAccount(userId: string, accountId: string) {
    const rows = await this.db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.accountId, accountId),
          isNull(transactions.deletedAt),
        ),
      );
    return rows.map(toEntity);
  }

  /** Borra los movimientos vigentes de una cuenta (soft delete). */
  async softDeleteOfAccount(userId: string, accountId: string) {
    await this.db
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(
        and(
          eq(transactions.userId, userId),
          eq(transactions.accountId, accountId),
          isNull(transactions.deletedAt),
        ),
      );
  }

  async softDelete(userId: string, id: string) {
    const rows = await this.db
      .update(transactions)
      .set({ deletedAt: new Date() })
      .where(this.owned(userId, id))
      .returning({ id: transactions.id });
    return rows.length > 0;
  }

  private owned(userId: string, id: string) {
    return and(
      eq(transactions.id, id),
      eq(transactions.userId, userId),
      isNull(transactions.deletedAt),
    );
  }
}
