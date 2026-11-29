import { Injectable } from '@nestjs/common';
import type {
  CreateTransactionInput,
  ListTransactionsQuery,
  Transaction as TransactionDto,
  UpdateTransactionInput,
} from '@monetro/shared';
import { createTransactionSchema } from '@monetro/shared';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi } from '../accounts/index.js';
import { CategoriesApi } from '../categories/index.js';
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
  ) {}

  async list(userId: string, query: ListTransactionsQuery) {
    return (await this.repo.list(userId, query)).map(toDto);
  }

  /** Alta manual: queda confirmada. */
  async create(userId: string, input: CreateTransactionInput) {
    const data = createTransactionSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, data);
    if (data.categoryId) await this.categories.assertOwned(userId, data.categoryId);
    const tx = Transaction.create(
      {
        ...data,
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
      { ...changes, ...(occurredAt && { occurredAt: new Date(occurredAt) }) },
      account,
    );
    await this.repo.update(tx);
    return toDto(tx);
  }

  async remove(userId: string, id: string) {
    if (!(await this.repo.softDelete(userId, id))) throw notFound();
  }
}
