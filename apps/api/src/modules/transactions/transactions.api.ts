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
  TransactionDetails,
  TransactionPage,
  TransactionRuleMatch,
  TransactionSource,
  UpdateTransactionInput,
} from '@monetro/shared';
import { adjustBalanceSchema, createTransactionSchema, todayInBuenosAires } from '@monetro/shared';
import { ExchangeRatesApi } from '../currencies/index.js';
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

/** Dólar con el que se pasan los movimientos a USD: oficial, venta. */
const USD_CASA = 'oficial';

/** Fecha del movimiento en Buenos Aires, AAAA-MM-DD. */
const dayOf = (d: Date) => todayInBuenosAires(d);

/** Monto en USD al dólar de ese día. USD queda igual. Null si no hay cotización. */
function toUsd(amount: string, currency: Currency, rate: string | null): string | null {
  if (currency === 'USD') return new Decimal(amount).toDecimalPlaces(2).toFixed(2);
  if (!rate) return null;
  return new Decimal(amount).div(rate).toDecimalPlaces(2).toFixed(2);
}

/** Ingresos y gastos de todo el filtro en USD. Null si falta alguna cotización del período. */
function totalsUsd(
  rows: { amount: string; currency: Currency; type: TransactionType; occurredAt: Date }[],
  rates: Map<string, { sell: string; date: string } | null>,
): { income: string; expense: string } | null {
  let income = new Decimal(0);
  let expense = new Decimal(0);
  for (const r of rows) {
    const usd = toUsd(r.amount, r.currency, rates.get(dayOf(r.occurredAt))?.sell ?? null);
    if (usd === null) return null;
    if (r.type === 'income') income = income.plus(usd);
    else expense = expense.plus(usd);
  }
  return { income: income.toFixed(2), expense: expense.toFixed(2) };
}

@Injectable()
export class TransactionsApi {
  constructor(
    private readonly repo: TransactionsRepository,
    private readonly accounts: AccountsApi,
    private readonly categories: CategoriesApi,
    private readonly rules: RulesApi,
    private readonly exchangeRates: ExchangeRatesApi,
  ) {}

  /** Movimientos vigentes entre `ids` (los borrados no aparecen). Para saber si un pago sigue en pie. */
  async findActive(userId: string, ids: string[]): Promise<TransactionDto[]> {
    return (await this.repo.findActive(userId, ids)).map(toDto);
  }

  /** Una página del listado, con el total del filtro y los totales por moneda. */
  async list(userId: string, query: ListTransactionsQuery): Promise<TransactionPage> {
    const [rows, total, totals, counted] = await Promise.all([
      this.repo.list(userId, query),
      this.repo.count(userId, query),
      this.repo.totals(userId, query),
      this.repo.countedRows(userId, query),
    ]);
    // Cada movimiento se pasa a USD con el dólar oficial (venta) de su día.
    const rates = await this.exchangeRates.sellRates(USD_CASA, [
      ...rows.map((r) => dayOf(r.tx.snapshot.occurredAt)),
      ...counted.map((r) => dayOf(r.occurredAt)),
    ]);
    return {
      items: rows.map(({ tx, balanceAfter, accountExcluded }) => {
        const dto = toDto(tx);
        const rate = rates.get(dayOf(tx.snapshot.occurredAt)) ?? null;
        return {
          ...dto,
          balanceAfter,
          accountExcludedFromStats: accountExcluded,
          usdRate: rate?.sell ?? null,
          usdRateDate: rate?.date ?? null,
          usdAmount: toUsd(dto.amount, dto.currency, rate?.sell ?? null),
        };
      }),
      total,
      totals: totals.map((t) => ({ ...t, currency: t.currency as Currency })),
      totalsUsd: totalsUsd(counted, rates),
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
          !data.creditCardId && (!!target || (data.excludeFromStats ?? !!effects.excludeFromStats)),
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
    source: Extract<TransactionSource, 'email' | 'statement'> = 'email',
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
        source,
      },
      account,
    );
    return this.save(tx, target);
  }

  /** Movimientos de una tarjeta y de su cuenta (sin tarjeta), para cruzarlos con un resumen. */
  async listForStatement(userId: string, cardId: string, accountId: string) {
    const toRef = (tx: Transaction) => {
      const s = tx.snapshot;
      return {
        id: s.id,
        type: s.type,
        amount: s.money.toString(),
        currency: s.money.currency,
        description: s.description,
        day: dayOf(s.occurredAt),
        status: s.status,
      };
    };
    const all = await this.repo.listAll(userId);
    return {
      card: all.filter((t) => t.snapshot.creditCardId === cardId).map(toRef),
      account: all
        .filter((t) => t.snapshot.accountId === accountId && !t.snapshot.creditCardId)
        .map(toRef),
    };
  }

  /**
   * Detalle de un movimiento: su dólar oficial de ese día (y el monto en USD) y las reglas que
   * coinciden hoy con él. Las reglas son aproximadas: no se guarda cuáles se aplicaron al crearlo.
   */
  async details(userId: string, id: string): Promise<TransactionDetails> {
    const tx = await this.repo.find(userId, id);
    if (!tx) throw notFound();
    const dto = toDto(tx);
    const day = dayOf(tx.snapshot.occurredAt);
    const rate = (await this.exchangeRates.sellRates(USD_CASA, [day])).get(day) ?? null;

    const subject = {
      description: dto.description,
      amount: dto.amount,
      type: dto.type,
      accountId: dto.accountId,
      creditCardId: dto.creditCardId,
    };
    // Lista ordenada por prioridad: para cada tipo de acción, gana la primera regla que coincide.
    const claimed = new Set<string>();
    const rules: TransactionRuleMatch[] = [];
    for (const rule of await this.rules.list(userId)) {
      if (!this.rules.matches(rule, subject)) continue;
      let applies = false;
      for (const action of rule.actions) {
        const key = action.type === 'set_description' ? 'description' : action.type;
        if (claimed.has(key)) continue;
        claimed.add(key);
        applies = true;
      }
      rules.push({
        id: rule.id,
        name: rule.name,
        priority: rule.priority,
        applies,
        actions: rule.actions,
      });
    }

    return {
      transaction: dto,
      usd: {
        casa: USD_CASA,
        rate: rate?.sell ?? null,
        rateDate: rate?.date ?? null,
        amount: toUsd(dto.amount, dto.currency, rate?.sell ?? null),
      },
      rules,
    };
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
