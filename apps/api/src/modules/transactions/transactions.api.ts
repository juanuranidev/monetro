import { Injectable } from '@nestjs/common';
import type {
  CreateTransactionInput,
  Currency,
  TransactionStatus,
  TransactionType,
  ListTransactionsQuery,
  Transaction as TransactionDto,
  TransactionPage,
  UpdateTransactionInput,
} from '@monetro/shared';
import { createTransactionSchema } from '@monetro/shared';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi } from '../accounts/index.js';
import { CategoriesApi } from '../categories/index.js';
import { RulesApi } from '../rules/index.js';
import { Transaction } from './domain/transaction.js';
import { TransactionsRepository } from './infrastructure/transactions.repository.js';

const notFound = () => new DomainError('NOT_FOUND', 'Movimiento no encontrado');

const toDto = (tx: Transaction): TransactionDto => {
  const { money, userId: _userId, occurredAt, ...rest } = tx.snapshot;
  return {
    ...rest,
    amount: money.toString(),
    currency: money.currency,
    occurredAt: occurredAt.toISOString(),
  };
};

@Injectable()
export class TransactionsApi {
  constructor(
    private readonly repo: TransactionsRepository,
    private readonly accounts: AccountsApi,
    private readonly categories: CategoriesApi,
    private readonly rules: RulesApi,
  ) {}

  /** Una página del listado, con el total del filtro y los totales por moneda. */
  async list(userId: string, query: ListTransactionsQuery): Promise<TransactionPage> {
    const [rows, total, totals] = await Promise.all([
      this.repo.list(userId, query),
      this.repo.count(userId, query),
      this.repo.totals(userId, query),
    ]);
    return {
      items: rows.map(({ tx, balanceAfter, accountExcluded }) => ({
        ...toDto(tx),
        balanceAfter,
        accountExcludedFromStats: accountExcluded,
      })),
      total,
      totals: totals.map((t) => ({ ...t, currency: t.currency as Currency })),
    };
  }

  /** Alta manual: queda confirmada. Las reglas solo completan lo que el usuario dejó vacío. */
  async create(userId: string, input: CreateTransactionInput) {
    const data = createTransactionSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, data);
    if (data.categoryId) await this.categories.assertOwned(userId, data.categoryId);
    const effects = await this.rules.evaluate(userId, data);
    const tx = Transaction.create(
      {
        ...data,
        categoryId: data.categoryId ?? (await this.ownedCategory(userId, effects.categoryId)),
        // Un consumo con tarjeta no se puede excluir de estadísticas: solo se borra.
        excludeFromStats: !data.creditCardId && (data.excludeFromStats ?? !!effects.excludeFromStats),
        userId,
        occurredAt: new Date(data.occurredAt),
        status: 'confirmed',
        source: 'manual',
      },
      account,
    );
    await this.repo.insert(tx);
    return toDto(tx);
  }

  /** Alta desde un aviso del banco: queda confirmada o pendiente según la preferencia del usuario. */
  async createFromImport(
    userId: string,
    input: {
      type: TransactionType;
      amount: string;
      currency: Currency;
      description: string;
      occurredAt: Date;
      accountId: string;
      creditCardId: string | null;
    },
    status: TransactionStatus,
  ) {
    const account = await this.accounts.getPostableAccount(userId, input);
    // Los importados reciben todas las acciones de las reglas (categoría, exclusión y descripción).
    const effects = await this.rules.evaluate(userId, input);
    const tx = Transaction.create(
      {
        ...input,
        description: effects.description ?? input.description,
        categoryId: await this.ownedCategory(userId, effects.categoryId),
        excludeFromStats: !input.creditCardId && !!effects.excludeFromStats,
        userId,
        status,
        source: 'email',
      },
      account,
    );
    await this.repo.insert(tx);
    return toDto(tx);
  }

  async update(userId: string, id: string, input: UpdateTransactionInput) {
    const tx = await this.repo.find(userId, id);
    if (!tx) throw notFound();
    const current = tx.snapshot;
    // Cambiar de cuenta sin decir nada de la tarjeta la saca: la tarjeta era de la cuenta anterior.
    const accountId = input.accountId ?? current.accountId;
    const creditCardId =
      input.creditCardId !== undefined
        ? input.creditCardId
        : accountId === current.accountId
          ? current.creditCardId
          : null;
    const account = await this.accounts.getPostableAccount(userId, { accountId, creditCardId });
    if (input.categoryId) await this.categories.assertOwned(userId, input.categoryId);
    const { occurredAt, accountId: _a, creditCardId: _c, ...changes } = input;
    tx.update(
      {
        ...changes,
        ...(occurredAt && { occurredAt: new Date(occurredAt) }),
        // Un consumo con tarjeta no se puede excluir de estadísticas: solo se borra.
        ...(creditCardId && { excludeFromStats: false }),
      },
      account,
    );
    await this.repo.update(tx);
    return toDto(tx);
  }

  /**
   * Aplica una regla a todos los movimientos que ya existen y coinciden. A pedido del usuario:
   * acá sí pisa la categoría y la descripción que tuvieran. Devuelve cuántos cambió.
   */
  async applyRule(userId: string, ruleId: string) {
    const rule = await this.rules.get(userId, ruleId);
    const effects = rule.actions;
    let updated = 0;
    for (const tx of await this.repo.listAll(userId)) {
      const s = tx.snapshot;
      // Las reglas no tocan pendientes, y la exclusión no se marca en movimientos con tarjeta.
      if (s.status !== 'confirmed') continue;
      const subject = { ...s, amount: s.money.toString() };
      if (!this.rules.matches(rule, subject)) continue;
      const change: { categoryId?: string; excludeFromStats?: boolean; description?: string } = {};
      for (const a of effects) {
        if (a.type === 'set_category') change.categoryId = a.categoryId;
        if (a.type === 'exclude_from_stats' && !s.creditCardId) change.excludeFromStats = true;
        if (a.type === 'set_description') change.description = a.value;
      }
      if (Object.keys(change).length === 0) continue;
      await this.repo.patch(userId, s.id, change);
      updated++;
    }
    return { updated };
  }

  /** La categoría de una regla puede haberse borrado después: en ese caso se ignora. */
  private async ownedCategory(userId: string, categoryId: string | undefined) {
    if (!categoryId) return null;
    return this.categories.assertOwned(userId, categoryId).then(
      () => categoryId,
      () => null,
    );
  }

  async remove(userId: string, id: string) {
    if (!(await this.repo.softDelete(userId, id))) throw notFound();
  }
}
