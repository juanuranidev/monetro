import { Injectable } from '@nestjs/common';
import { Decimal } from 'decimal.js';
import type {
  AdjustBalanceInput,
  AdjustBalanceResult,
  AppliedRule,
  CreateTransactionInput,
  Currency,
  RuleAction,
  RuleApplication,
  TransactionStatus,
  TransactionType,
  ListTransactionsQuery,
  Transaction as TransactionDto,
  TransactionAppliedRule,
  TransactionDetails,
  TransactionPage,
  TransactionSource,
  TransferSuggestion,
  UpdateTransactionInput,
  UserSettings,
} from '@monetro/shared';
import {
  adjustBalanceSchema,
  createTransactionSchema,
  flagAmbiguous,
  hasTransferKeyword,
  todayInBuenosAires,
} from '@monetro/shared';
import { ExchangeRatesApi } from '../currencies/index.js';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi, type PostableAccount } from '../accounts/index.js';
import { CategoriesApi } from '../categories/index.js';
import { UsersApi } from '../users/index.js';
import { RulesApi } from '../rules/index.js';
import { v7 as uuidv7 } from 'uuid';
import { Transaction } from './domain/transaction.js';

import { TransactionsRepository } from './infrastructure/transactions.repository.js';

const notFound = () => new DomainError('NOT_FOUND', 'Movimiento no encontrado');

/** Registro de las reglas que aportaron; `drop` saca las acciones que no llegaron a aplicarse. */
const toApplied = (applications: RuleApplication[], drop: RuleAction['type'][] = []) =>
  applications.flatMap(({ rule, kinds }): AppliedRule[] => {
    const kept = kinds.filter((k) => !drop.includes(k));
    if (kept.length === 0) return [];
    return [
      {
        ruleId: rule.id,
        name: rule.name,
        kinds: kept,
        definition: { match: rule.match, conditions: rule.conditions, actions: rule.actions },
      },
    ];
  });

/** JSON con las claves ordenadas: Postgres reordena las claves de jsonb al guardarlas. */
const stableJson = (value: unknown): string =>
  JSON.stringify(value, (_, v: unknown) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a.localeCompare(b)))
      : v,
  );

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
    private readonly users: UsersApi,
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
      summed: counted.length,
    };
  }

  /** Movimientos sin tarjeta de una cuenta entre dos fechas: para detectar duplicados al importar. */
  async findOnAccount(userId: string, accountId: string, from: string, to: string) {
    const out: TransactionDto[] = [];
    for (let offset = 0; ; offset += 100) {
      const rows = await this.repo.list(userId, {
        accountId,
        from,
        to,
        card: 'none',
        limit: 100,
        offset,
      });
      out.push(...rows.map(({ tx }) => toDto(tx)));
      if (rows.length < 100) return out;
    }
  }

  /** Alta manual: queda confirmada. Las reglas solo completan lo que el usuario dejó vacío. */
  async create(userId: string, input: CreateTransactionInput) {
    const { destinationCbu, ...data } = createTransactionSchema.parse(input);
    const account = await this.accounts.getPostableAccount(userId, data);
    if (data.categoryId) await this.categories.assertOwned(userId, data.categoryId);
    const { effects, applications } = await this.rules.applyTo(userId, data);
    const target = await this.transferTarget(userId, destinationCbu, account);
    // Las reglas solo completan lo vacío: si el usuario eligió categoría o exclusión, no cuentan.
    const drop: RuleAction['type'][] = ['set_description'];
    if (data.categoryId) drop.push('set_category');
    if (data.creditCardId || data.excludeFromStats !== undefined) drop.push('exclude_from_stats');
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
        appliedRules: toApplied(applications, drop),
      },
      account,
    );
    const saved = await this.save(tx, target);
    // Sin cuenta destino elegida, puede ser la otra pata de algo ya cargado (modo automático).
    if (!target) await this.matchTransfers(userId, [tx.snapshot.id]).catch(() => undefined);
    return saved;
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
      /** Lo pide el origen (Mercado Pago: cargas de saldo propias). */
      excludeFromStats?: boolean;
      /** False: se carga tal como viene, sin las reglas del usuario. */
      applyRules?: boolean;
    },
    status: TransactionStatus,
    source: Extract<TransactionSource, 'email' | 'statement' | 'mercadopago'> = 'email',
  ) {
    const { destinationCbu, excludeFromStats: fromOrigin, applyRules = true, ...data } = input;
    const account = await this.accounts.getPostableAccount(userId, data);
    // Los importados reciben todas las acciones de las reglas (categoría, exclusión y descripción).
    const { effects, applications } = applyRules
      ? await this.rules.applyTo(userId, data)
      : { effects: {} as Awaited<ReturnType<RulesApi['applyTo']>>['effects'], applications: [] };
    const target = await this.transferTarget(userId, destinationCbu ?? null, account);
    const tx = Transaction.create(
      {
        ...data,
        description: effects.description ?? data.description,
        categoryId: await this.ownedCategory(userId, effects.categoryId),
        excludeFromStats:
          !data.creditCardId && (!!target || !!effects.excludeFromStats || !!fromOrigin),
        userId,
        status,
        source,
        appliedRules: toApplied(applications, data.creditCardId ? ['exclude_from_stats'] : []),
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
   * Detalle de un movimiento: su dólar oficial de ese día (y el monto en USD) y todas las reglas
   * que se le aplicaron, con su estado de hoy (activa, desactivada, eliminada o modificada).
   */
  async details(userId: string, id: string): Promise<TransactionDetails> {
    const tx = await this.repo.find(userId, id);
    if (!tx) throw notFound();
    const dto = toDto(tx);
    const day = dayOf(tx.snapshot.occurredAt);
    const linkId = tx.snapshot.transferLinkId;
    const otherLeg = linkId
      ? (await this.repo.findByTransferLink(userId, linkId)).find((l) => l.snapshot.id !== id)
      : undefined;
    const rate = (await this.exchangeRates.sellRates(USD_CASA, [day])).get(day) ?? null;

    // Lo que se guardó al aplicar cada regla, con su estado de hoy.
    const current = await this.rules.list(userId);
    const appliedRules: TransactionAppliedRule[] = tx.snapshot.appliedRules.map((a) => {
      const rule = current.find((r) => r.id === a.ruleId);
      if (!rule)
        return {
          ruleId: a.ruleId,
          name: a.name,
          kinds: a.kinds,
          status: 'deleted',
          changedSince: false,
        };
      const definition = { match: rule.match, conditions: rule.conditions, actions: rule.actions };
      return {
        ruleId: a.ruleId,
        name: rule.name,
        kinds: a.kinds,
        status: rule.enabled ? 'active' : 'disabled',
        changedSince: rule.name !== a.name || stableJson(definition) !== stableJson(a.definition),
      };
    });

    return {
      transaction: dto,
      usd: {
        casa: USD_CASA,
        rate: rate?.sell ?? null,
        rateDate: rate?.date ?? null,
        amount: toUsd(dto.amount, dto.currency, rate?.sell ?? null),
      },
      appliedRules,
      linkedLeg: otherLeg ? toDto(otherLeg) : null,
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
    // Si el movimiento es pata de una transferencia y la preferencia está activa, la otra pata recibe la
    // misma categoría (también si ya tenía otra), en la misma transacción de base. No toca exclusiones ni saldos.
    const linkId = tx.snapshot.transferLinkId;
    const propagate =
      linkId && input.categoryId !== undefined
        ? (await this.users.getSettings(userId)).propagateTransferCategory
        : false;
    await this.repo.update(
      tx,
      propagate && linkId ? { linkId, categoryId: input.categoryId ?? null } : undefined,
    );
    return toDto(tx);
  }

  /** Confirma los pendientes de `ids`. Los que no son del usuario o ya están confirmados se saltean. */
  async confirmPending(userId: string, ids: string[]) {
    let confirmed = 0;
    for (const id of ids) {
      const tx = await this.repo.find(userId, id);
      if (!tx || tx.snapshot.status !== 'pending_review') continue;
      await this.update(userId, id, { status: 'confirmed' });
      confirmed++;
    }
    return { confirmed };
  }

  /** Cambia la categoría de varios movimientos del usuario. Los ajenos se saltean. */
  async setCategory(userId: string, ids: string[], categoryId: string | null) {
    if (categoryId) await this.categories.assertOwned(userId, categoryId);
    let updated = 0;
    for (const id of ids) {
      if (!(await this.repo.find(userId, id))) continue;
      await this.update(userId, id, { categoryId });
      updated++;
    }
    return { updated };
  }

  /**
   * Excluye o incluye de estadísticas a varios movimientos. Un consumo con tarjeta no se puede excluir
   * (update lo deja sin excluir): se cuenta igual, como antes.
   */
  async setExcludeFromStats(userId: string, ids: string[], excludeFromStats: boolean) {
    let updated = 0;
    for (const id of ids) {
      if (!(await this.repo.find(userId, id))) continue;
      await this.update(userId, id, { excludeFromStats });
      updated++;
    }
    return { updated };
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
      const change: {
        categoryId?: string;
        excludeFromStats?: boolean;
        description?: string;
        appliedRules?: AppliedRule[];
      } = {};
      const kinds: RuleAction['type'][] = [];
      for (const a of effects) {
        if (a.type === 'set_category') change.categoryId = a.categoryId;
        if (a.type === 'exclude_from_stats' && !s.creditCardId) change.excludeFromStats = true;
        if (a.type === 'set_description') change.description = a.value;
        if (a.type === 'exclude_from_stats' && s.creditCardId) continue;
        kinds.push(a.type);
      }
      if (kinds.length === 0) continue;
      // Guarda esta regla en el movimiento (reemplaza el registro anterior de la misma regla).
      change.appliedRules = [
        ...s.appliedRules.filter((a) => a.ruleId !== rule.id),
        {
          ruleId: rule.id,
          name: rule.name,
          kinds,
          definition: { match: rule.match, conditions: rule.conditions, actions: rule.actions },
        },
      ];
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

  /**
   * Vincula dos movimientos como una transferencia entre cuentas propias: salida y entrada, mismo monto
   * y moneda, cuentas distintas y sin tarjeta. Los dos quedan fuera de estadísticas.
   */
  async linkTransfer(userId: string, id: string, otherId: string) {
    if (id === otherId) throw new DomainError('VALIDATION_ERROR', 'Elegí otro movimiento');
    const [a, b] = await Promise.all([this.repo.find(userId, id), this.repo.find(userId, otherId)]);
    if (!a || !b) throw notFound();
    const sa = a.snapshot;
    const sb = b.snapshot;
    if (sa.creditCardId || sb.creditCardId)
      throw new DomainError('VALIDATION_ERROR', 'Los movimientos de tarjeta no se vinculan');
    if (sa.accountId === sb.accountId)
      throw new DomainError('VALIDATION_ERROR', 'Los dos movimientos están en la misma cuenta');
    if (sa.type === sb.type)
      throw new DomainError('VALIDATION_ERROR', 'Una transferencia es una salida y una entrada');
    if (
      sa.money.currency !== sb.money.currency ||
      !new Decimal(sa.money.toString()).eq(sb.money.toString())
    )
      throw new DomainError('VALIDATION_ERROR', 'Los montos o las monedas no coinciden');
    if (sa.transferLinkId || sb.transferLinkId)
      throw new DomainError('VALIDATION_ERROR', 'Ya está vinculado');

    const linkId = uuidv7();
    a.linkTransfer(linkId);
    b.linkTransfer(linkId);
    await this.repo.update(a);
    await this.repo.update(b);
    return [toDto(a), toDto(b)];
  }

  /** Quita el vínculo de las dos patas. Siguen fuera de estadísticas: eso se cambia a mano. */
  async unlinkTransfer(userId: string, id: string) {
    const tx = await this.repo.find(userId, id);
    if (!tx) throw notFound();
    const linkId = tx.snapshot.transferLinkId;
    if (!linkId) return;
    for (const leg of await this.repo.findByTransferLink(userId, linkId)) {
      leg.unlinkTransfer();
      await this.repo.update(leg);
    }
  }

  /**
   * Borra los movimientos de una cuenta (y de sus tarjetas). Si alguno era pata de una transferencia,
   * la otra pata queda sin vínculo; sigue fuera de estadísticas, como con `unlinkTransfer`.
   */
  async removeOfAccount(userId: string, accountId: string) {
    const mine = await this.repo.listOfAccount(userId, accountId);
    const linkIds = new Set(
      mine.map((t) => t.snapshot.transferLinkId).filter((id): id is string => !!id),
    );
    for (const linkId of linkIds) {
      for (const leg of await this.repo.findByTransferLink(userId, linkId)) {
        if (leg.snapshot.accountId === accountId) continue;
        leg.unlinkTransfer();
        await this.repo.update(leg);
      }
    }
    await this.repo.softDeleteOfAccount(userId, accountId);
  }

  /**
   * Los pares ingreso/gasto que parecen una transferencia entre cuentas propias, según las preferencias
   * del usuario (días de diferencia y palabras clave en las dos descripciones). Monto, moneda y tipo
   * opuesto siempre cuentan. `ambiguous`: una pata entra en más de un par.
   */
  private async transferPairs(userId: string, s: UserSettings) {
    const pairs = await this.repo.findTransferPairs(userId, s.transferMatchDays);
    const wanted = s.transferMatchDescription
      ? pairs.filter(
          (p) =>
            hasTransferKeyword(p.income.snapshot.description, s.transferMatchKeywords) &&
            hasTransferKeyword(p.expense.snapshot.description, s.transferMatchKeywords),
        )
      : pairs;
    return flagAmbiguous(wanted, (leg) => leg.snapshot.id);
  }

  /** Pares sugeridos como transferencia (todo el historial). Vacío si el emparejado está apagado. */
  async listTransferSuggestions(userId: string): Promise<TransferSuggestion[]> {
    const settings = await this.users.getSettings(userId);
    if (settings.transferMatchMode === 'off') return [];
    const pairs = await this.transferPairs(userId, settings);
    return pairs.map((p) => ({
      income: toDto(p.income),
      expense: toDto(p.expense),
      ambiguous: p.ambiguous,
    }));
  }

  /** Vincula todos los pares sugeridos que no son ambiguos. Devuelve cuántos vinculó. */
  async linkClearTransferSuggestions(userId: string) {
    const settings = await this.users.getSettings(userId);
    if (settings.transferMatchMode === 'off') return { linked: 0 };
    let linked = 0;
    for (const p of await this.transferPairs(userId, settings)) {
      if (p.ambiguous) continue;
      await this.linkTransfer(userId, p.income.snapshot.id, p.expense.snapshot.id);
      linked++;
    }
    return { linked };
  }

  /** El usuario dice que ese par no es una transferencia. */
  async dismissTransferSuggestion(userId: string, incomeId: string, expenseId: string) {
    const [income, expense] = await Promise.all([
      this.repo.find(userId, incomeId),
      this.repo.find(userId, expenseId),
    ]);
    if (!income || !expense) throw notFound();
    await this.repo.dismissTransferPair(userId, incomeId, expenseId);
  }

  /**
   * Después de agregar movimientos: con el modo "auto", vincula los pares claros (sin ambigüedad) donde
   * participa alguno de `ids`. Con "suggest" o "off" no hace nada: las sugerencias se calculan al pedirlas.
   */
  async matchTransfers(userId: string, ids: string[]) {
    const settings = await this.users.getSettings(userId);
    if (settings.transferMatchMode !== 'auto' || ids.length === 0) return;
    const touched = new Set(ids);
    for (const p of await this.transferPairs(userId, settings)) {
      const { income, expense } = p;
      if (p.ambiguous || !(touched.has(income.snapshot.id) || touched.has(expense.snapshot.id)))
        continue;
      await this.linkTransfer(userId, income.snapshot.id, expense.snapshot.id);
    }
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
