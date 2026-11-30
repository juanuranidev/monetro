import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import type {
  AdjustBalanceInput,
  AdjustBalanceResult,
  CreateTransactionInput,
  Currency,
  TransactionStatus,
  TransactionType,
  ListTransactionsQuery,
  Transaction as TransactionDto,
  TransactionPage,
  UpdateTransactionInput,
} from '@monetro/shared';
import { adjustBalanceSchema, createTransactionSchema } from '@monetro/shared';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi, type PostableAccount } from '../accounts/index.js';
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
    const { destinationCbu, ...data } = createTransactionSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, data);
    if (data.categoryId) await this.categories.assertOwned(userId, data.categoryId);
    const effects = await this.rules.evaluate(userId, data);
    const target = await this.transferTarget(userId, destinationCbu, account);
    const tx = Transaction.create(
      {
        ...data,
        categoryId: data.categoryId ?? (await this.ownedCategory(userId, effects.categoryId)),
        // Un consumo con tarjeta no se puede excluir de estadísticas: solo se borra.
        excludeFromStats:
          !data.creditCardId &&
          (!!target || (data.excludeFromStats ?? !!effects.excludeFromStats)),
        userId,
        occurredAt: new Date(data.occurredAt),
        status: 'confirmed',
        source: 'manual',
      },
      account,
    );
    return this.save(tx, target);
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
      destinationCbu?: string | null;
    },
    status: TransactionStatus,
  ) {
    const { destinationCbu, ...data } = input;
    const account = await this.accounts.getPostableAccount(userId, data);
    // Los importados reciben todas las acciones de las reglas (categoría, exclusión y descripción).
    const effects = await this.rules.evaluate(userId, data);
    const target = await this.transferTarget(userId, destinationCbu ?? null, account);
    const tx = Transaction.create(
      {
        ...data,
        description: effects.description ?? data.description,
        categoryId: await this.ownedCategory(userId, effects.categoryId),
        excludeFromStats: !data.creditCardId && (!!target || !!effects.excludeFromStats),
        userId,
        status,
        source: 'email',
      },
      account,
    );
    return this.save(tx, target);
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

  /**
   * Nivelar: iguala el saldo de la cuenta con el que informa el banco. Crea un movimiento por la
   * diferencia (egreso si Monetro está arriba, ingreso si está abajo), confirmado y excluido de
   * estadísticas: no es gasto ni ingreso real, pero sí cuenta en el saldo. Sin diferencia, no crea nada.
   */
  async adjustBalance(
    userId: string,
    accountId: string,
    input: AdjustBalanceInput,
  ): Promise<AdjustBalanceResult> {
    const { bankBalance, currency } = adjustBalanceSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, {
      accountId,
      creditCardId: null,
    });
    if (currency !== account.currency) {
      throw new DomainError(
        'CURRENCY_MISMATCH',
        `La cuenta es en ${account.currency}: el saldo del banco tiene que ser en esa moneda`,
      );
    }
    // Los consumos con tarjeta no mueven el saldo hasta que se paga el resumen: no entran acá.
    const current = new Decimal(await this.accounts.initialBalance(userId, accountId)).plus(
      await this.repo.movedBy(userId, accountId),
    );
    const difference = new Decimal(bankBalance).minus(current);
    if (difference.isZero()) return { difference: '0.0000', transaction: null };

    const tx = Transaction.create(
      {
        userId,
        type: difference.isNegative() ? 'expense' : 'income',
        amount: difference.abs().toFixed(4),
        currency: account.currency,
        description: 'Ajuste de saldo',
        occurredAt: new Date(),
        categoryId: null,
        status: 'confirmed',
        source: 'adjustment',
        excludeFromStats: true,
      },
      account,
    );
    return { difference: difference.toFixed(4), transaction: await this.save(tx, null) };
  }

  /**
   * Una transferencia es un egreso en la cuenta de origen y un ingreso en la de destino, si el
   * CBU de destino es de otra cuenta tuya en la misma moneda. Si no, es un movimiento normal.
   */
  private async transferTarget(
    userId: string,
    cbu: string | null,
    from: PostableAccount,
  ): Promise<PostableAccount | null> {
    if (!cbu || from.creditCardId) return null;
    const to = await this.accounts.findAccountByCbu(userId, cbu);
    return to && to.accountId !== from.accountId && to.currency === from.currency ? to : null;
  }

  /** Guarda el movimiento y, si es transferencia, su otra pata en la cuenta destino. */
  private async save(tx: Transaction, target: PostableAccount | null) {
    const { userId, type, description, occurredAt, status, source, money } = tx.snapshot;
    const legs = [tx];
    if (target) {
      // La pata destino: signo contrario, sin categoría ni reglas, fuera de estadísticas.
      legs.push(
        Transaction.create(
          {
            userId,
            type: type === 'expense' ? 'income' : 'expense',
            amount: money.toString(),
            currency: money.currency,
            description,
            occurredAt,
            categoryId: null,
            status,
            source,
            excludeFromStats: true,
          },
          target,
        ),
      );
    }
    await this.repo.insertAll(legs);
    return toDto(tx);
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
