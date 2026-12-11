import { Injectable } from '@nestjs/common';
import {
  type Account,
  type CreateAccountInput,
  type CreateCreditCardInput,
  type CreditCard,
  type Currency,
  createAccountSchema,
  createCreditCardSchema,
  type UpdateAccountInput,
  type UpdateCreditCardInput,
} from '@monetro/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../common/domain-error.js';
import { BanksApi } from '../banks/index.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { accounts, creditCards } from './infrastructure/accounts.schema.js';

export interface PostableAccount {
  accountId: string;
  currency: Currency;
  creditCardId: string | null;
}

const accountNotFound = () => new DomainError('NOT_FOUND', 'Cuenta no encontrada');
const cardNotFound = () => new DomainError('NOT_FOUND', 'Tarjeta no encontrada');

const toAccount = (row: typeof accounts.$inferSelect): Account => ({
  id: row.id,
  name: row.name,
  alias: row.alias,
  emoji: row.emoji,
  currency: row.currency,
  initialBalance: row.initialBalance,
  excludeFromStats: row.excludeFromStats,
  cbu: row.cbu,
  bankId: row.bankId,
  createdAt: row.createdAt.toISOString(),
});

const toCard = (row: typeof creditCards.$inferSelect): CreditCard => ({
  id: row.id,
  accountId: row.accountId,
  name: row.name,
  brand: row.brand,
  level: row.level,
  lastFour: row.lastFour,
  limit: row.limit,
  closingDay: row.closingDay,
  dueDay: row.dueDay,
  createdAt: row.createdAt.toISOString(),
});

@Injectable()
export class AccountsApi {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly banks: BanksApi,
  ) {}

  // --- Cuentas

  async listAccounts(userId: string) {
    const rows = await this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .orderBy(asc(accounts.name));
    return rows.map(toAccount);
  }

  async createAccount(userId: string, input: CreateAccountInput) {
    const data = createAccountSchema.parse(input);
    await this.assertCbuFree(userId, data.cbu);
    if (data.bankId) {
      const bank = await this.banks.assertAccessible(userId, data.bankId);
      if (bank.status === 'proximamente')
        throw new DomainError('VALIDATION_ERROR', `${bank.name} todavía no está disponible.`);
    }
    const [row] = await this.db
      .insert(accounts)
      .values({ id: uuidv7(), userId, ...data })
      .returning();
    return toAccount(row!);
  }

  async updateAccount(userId: string, id: string, input: UpdateAccountInput) {
    await this.assertCbuFree(userId, input.cbu, id);
    if (input.bankId) await this.banks.assertAccessible(userId, input.bankId);
    const [row] = await this.db
      .update(accounts)
      .set({ ...input, updatedAt: new Date() })
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
      .returning();
    if (!row) throw accountNotFound();
    return toAccount(row);
  }

  /** Borra la cuenta y sus tarjetas (soft delete). Los movimientos los borra antes el llamador. */
  async deleteAccount(userId: string, id: string) {
    await this.db.transaction(async (tx) => {
      const now = new Date();
      const [row] = await tx
        .update(accounts)
        .set({ deletedAt: now })
        .where(and(eq(accounts.id, id), eq(accounts.userId, userId), isNull(accounts.deletedAt)))
        .returning({ id: accounts.id });
      if (!row) throw accountNotFound();
      await tx
        .update(creditCards)
        .set({ deletedAt: now })
        .where(and(eq(creditCards.accountId, id), isNull(creditCards.deletedAt)));
    });
  }

  // --- Tarjetas

  async listCards(userId: string) {
    const rows = await this.db
      .select()
      .from(creditCards)
      .where(and(eq(creditCards.userId, userId), isNull(creditCards.deletedAt)))
      .orderBy(asc(creditCards.name));
    return rows.map(toCard);
  }

  async createCard(userId: string, input: CreateCreditCardInput) {
    const data = createCreditCardSchema.parse(input);
    await this.findAccount(userId, data.accountId);
    const [row] = await this.db
      .insert(creditCards)
      .values({ id: uuidv7(), userId, ...data })
      .returning();
    return toCard(row!);
  }

  async updateCard(userId: string, id: string, input: UpdateCreditCardInput) {
    if (input.accountId) await this.findAccount(userId, input.accountId);
    const [row] = await this.db
      .update(creditCards)
      .set({ ...input, updatedAt: new Date() })
      .where(
        and(eq(creditCards.id, id), eq(creditCards.userId, userId), isNull(creditCards.deletedAt)),
      )
      .returning();
    if (!row) throw cardNotFound();
    return toCard(row);
  }

  async deleteCard(userId: string, id: string) {
    const [row] = await this.db
      .update(creditCards)
      .set({ deletedAt: new Date() })
      .where(
        and(eq(creditCards.id, id), eq(creditCards.userId, userId), isNull(creditCards.deletedAt)),
      )
      .returning({ id: creditCards.id });
    if (!row) throw cardNotFound();
  }

  // --- Para otros módulos

  /** Tarjeta del usuario con esos últimos 4 números, para asignar avisos importados. */
  /** Días de cierre y vencimiento que deja el último resumen cargado. */
  async setStatementDays(
    userId: string,
    cardId: string,
    days: { closingDay: number; dueDay: number },
  ) {
    const rows = await this.db
      .update(creditCards)
      .set({ ...days, updatedAt: new Date() })
      .where(
        and(
          eq(creditCards.id, cardId),
          eq(creditCards.userId, userId),
          isNull(creditCards.deletedAt),
        ),
      )
      .returning({ id: creditCards.id });
    if (rows.length === 0) throw cardNotFound();
  }

  async findCardByLastFour(userId: string, lastFour: string) {
    const [row] = await this.db
      .select({ id: creditCards.id, accountId: creditCards.accountId })
      .from(creditCards)
      .where(
        and(
          eq(creditCards.userId, userId),
          eq(creditCards.lastFour, lastFour),
          isNull(creditCards.deletedAt),
        ),
      );
    return row ?? null;
  }

  /** Cuenta propia con ese CBU, para detectar transferencias entre cuentas. */
  async findAccountByCbu(userId: string, cbu: string): Promise<PostableAccount | null> {
    const [row] = await this.db
      .select({ id: accounts.id, currency: accounts.currency })
      .from(accounts)
      .where(and(eq(accounts.userId, userId), eq(accounts.cbu, cbu), isNull(accounts.deletedAt)));
    return row ? { accountId: row.id, currency: row.currency, creditCardId: null } : null;
  }

  /** Valida que la cuenta (y la tarjeta, si viene) sean del usuario y acepten movimientos. */
  async getPostableAccount(
    userId: string,
    ref: { accountId: string; creditCardId: string | null },
  ): Promise<PostableAccount> {
    const account = await this.findAccount(userId, ref.accountId);
    if (ref.creditCardId) {
      const [card] = await this.db
        .select({ accountId: creditCards.accountId })
        .from(creditCards)
        .where(
          and(
            eq(creditCards.id, ref.creditCardId),
            eq(creditCards.userId, userId),
            isNull(creditCards.deletedAt),
          ),
        );
      if (!card) throw cardNotFound();
      if (card.accountId !== account.id) {
        throw new DomainError('VALIDATION_ERROR', 'La tarjeta no pertenece a esa cuenta');
      }
    }
    return { accountId: account.id, currency: account.currency, creditCardId: ref.creditCardId };
  }

  /**
   * Cuentas del mismo banco que `accountId` y en `currency` (la propia incluida si ya tiene esa
   * moneda). Sirve para mandar un aviso en dólares a la cuenta en dólares del mismo banco.
   */
  async sameBankAccountsInCurrency(userId: string, accountId: string, currency: Currency) {
    const own = await this.findAccount(userId, accountId);
    if (own.currency === currency) return [own.id];
    if (!own.bankId) return [];
    const rows = await this.db
      .select({ id: accounts.id })
      .from(accounts)
      .where(
        and(
          eq(accounts.userId, userId),
          eq(accounts.bankId, own.bankId),
          eq(accounts.currency, currency),
          isNull(accounts.deletedAt),
        ),
      )
      .orderBy(asc(accounts.createdAt));
    return rows.map((r) => r.id);
  }

  /** Saldo inicial de la cuenta, para calcular su saldo real al nivelarla. */
  async initialBalance(userId: string, id: string) {
    return (await this.findAccount(userId, id)).initialBalance;
  }

  private async assertCbuFree(userId: string, cbu: string | null | undefined, exceptId?: string) {
    if (!cbu) return;
    const found = await this.findAccountByCbu(userId, cbu);
    if (found && found.accountId !== exceptId) {
      throw new DomainError('NAME_TAKEN', 'Ese CBU ya está en otra de tus cuentas');
    }
  }

  private async findAccount(userId: string, id: string) {
    const [row] = await this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId), isNull(accounts.deletedAt)));
    if (!row) throw accountNotFound();
    return row;
  }
}
