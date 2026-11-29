import { Injectable } from '@nestjs/common';
import type { ListTransactionsQuery } from '@monetro/shared';
import { and, desc, eq, gte, isNull, lte } from 'drizzle-orm';
import { type Db, InjectDb } from '../../../database/database.module.js';
import { Money } from '../domain/money.js';
import { Transaction } from '../domain/transaction.js';
import { transactions } from './transactions.schema.js';

// shortcut: tope fijo sin paginación; paginar cuando un rango de fechas supere este número.
const LIST_LIMIT = 1000;

const toEntity = (row: typeof transactions.$inferSelect) =>
  Transaction.restore({ ...row, money: Money.of(row.amount, row.currency) });

const toRow = (tx: Transaction) => {
  const { money, ...rest } = tx.snapshot;
  return { ...rest, amount: money.toString(), currency: money.currency };
};

@Injectable()
export class TransactionsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async list(userId: string, query: ListTransactionsQuery) {
    const rows = await this.db
      .select()
      .from(transactions)
      .where(
        and(
          eq(transactions.userId, userId),
          isNull(transactions.deletedAt),
          query.from ? gte(transactions.occurredAt, new Date(query.from)) : undefined,
          query.to ? lte(transactions.occurredAt, new Date(query.to)) : undefined,
          query.accountId ? eq(transactions.accountId, query.accountId) : undefined,
          query.status ? eq(transactions.status, query.status) : undefined,
        ),
      )
      .orderBy(desc(transactions.occurredAt), desc(transactions.id))
      .limit(LIST_LIMIT);
    return rows.map(toEntity);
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
    change: { categoryId?: string; excludeFromStats?: boolean; description?: string },
  ) {
    await this.db
      .update(transactions)
      .set({ ...change, updatedAt: new Date() })
      .where(this.owned(userId, id));
  }

  async find(userId: string, id: string) {
    const [row] = await this.db.select().from(transactions).where(this.owned(userId, id));
    return row && toEntity(row);
  }

  async insert(tx: Transaction) {
    await this.db.insert(transactions).values(toRow(tx));
  }

  async update(tx: Transaction) {
    const { id, userId, ...row } = toRow(tx);
    await this.db
      .update(transactions)
      .set({ ...row, updatedAt: new Date() })
      .where(this.owned(userId, id));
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
