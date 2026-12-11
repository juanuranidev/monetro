import { Injectable } from '@nestjs/common';
import {
  type AccountMovementsImportPreview,
  type AccountMovementsImportResult,
  type AccountMovementsImportRow,
  todayInBuenosAires,
} from '@monetro/shared';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi } from '../accounts/index.js';
import { BanksApi } from '../banks/index.js';
import { TransactionsApi } from '../transactions/index.js';
import {
  type ExistingMovement,
  type MatchedMovement,
  matchMovements,
} from './domain/match-movements.js';
import { atNoon, readExcelRows } from './domain/read-excel.js';
import { excludedFromStats, readSantanderMovements } from './domain/santander-movements.js';

/**
 * Importa los movimientos del Excel de Santander a una cuenta de Santander que ya existe. Compara con lo
 * que hay en la cuenta; la persona elige si crea los faltantes, si reemplaza los modificados y si a los
 * nuevos se les aplican sus reglas.
 */
@Injectable()
export class AccountMovementsImportApi {
  constructor(
    private readonly accounts: AccountsApi,
    private readonly banks: BanksApi,
    private readonly transactions: TransactionsApi,
  ) {}

  /** Vista previa: no escribe nada. */
  async preview(
    userId: string,
    accountId: string,
    file: Buffer,
  ): Promise<AccountMovementsImportPreview> {
    const { matched } = await this.plan(userId, accountId, file);
    return {
      counts: {
        create: matched.filter((m) => m.status === 'create').length,
        identical: matched.filter((m) => m.status === 'identical').length,
        modified: matched.filter((m) => m.status === 'modified').length,
      },
      rows: matched.map(toRow),
    };
  }

  /**
   * Aplica los cambios. Los faltantes quedan confirmados con origen de importación. Si algo falla a mitad,
   * se deshace lo ya escrito: los creados se borran y los reemplazados vuelven a su valor anterior.
   */
  async apply(
    userId: string,
    accountId: string,
    file: Buffer,
    options: { createMissing: boolean; replaceModified: boolean; applyRules: boolean },
  ): Promise<AccountMovementsImportResult> {
    const { account, matched } = await this.plan(userId, accountId, file);
    const toCreate = options.createMissing ? matched.filter((m) => m.status === 'create') : [];
    const toReplace = options.replaceModified ? matched.filter((m) => m.status === 'modified') : [];

    const createdIds: string[] = [];
    const replaced: ExistingMovement[] = [];
    try {
      for (const m of toCreate) {
        const tx = await this.transactions.createFromImport(
          userId,
          {
            type: m.row.type,
            amount: m.row.amount,
            currency: account.currency,
            description: m.row.description,
            occurredAt: new Date(atNoon(m.row.date)),
            accountId,
            creditCardId: null,
            excludeFromStats: excludedFromStats(m.row),
            applyRules: options.applyRules,
          },
          'confirmed',
          'statement',
        );
        createdIds.push(tx.id);
      }
      for (const m of toReplace) {
        const previous = m.existing!;
        await this.transactions.update(userId, previous.id, {
          type: m.row.type,
          amount: m.row.amount,
          description: m.row.description,
        });
        replaced.push(previous);
      }
    } catch (error) {
      for (const id of createdIds.reverse()) {
        await this.transactions.remove(userId, id).catch(() => undefined);
      }
      for (const previous of replaced.reverse()) {
        await this.transactions
          .update(userId, previous.id, {
            type: previous.type,
            amount: previous.amount,
            description: previous.description,
          })
          .catch(() => undefined);
      }
      throw error;
    }
    // Si alguno es la otra pata de una transferencia ya cargada en otra cuenta (modo automático).
    await this.transactions.matchTransfers(userId, createdIds).catch(() => undefined);

    return {
      created: createdIds.length,
      replaced: replaced.length,
      identical: matched.filter((m) => m.status === 'identical').length,
    };
  }

  private async plan(userId: string, accountId: string, file: Buffer) {
    const account = (await this.accounts.listAccounts(userId)).find((a) => a.id === accountId);
    if (!account) throw new DomainError('NOT_FOUND', 'No encontramos esa cuenta.');
    const bank = (await this.banks.list(userId)).find((b) => b.id === account.bankId);
    if (bank?.slug !== 'santander') {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Esta importación es solo para cuentas de Santander.',
      );
    }

    const excel = readSantanderMovements(await readExcelRows(file));
    // Pesos y dólares no se mezclan: la moneda del Excel tiene que ser la de la cuenta.
    if (excel.currency !== account.currency) {
      const name = (c: string) => (c === 'USD' ? 'dólares' : 'pesos');
      throw new DomainError(
        'VALIDATION_ERROR',
        `Este Excel es de una cuenta en ${name(excel.currency)} y la cuenta elegida está en ${name(account.currency)}. Elegí la cuenta en ${name(excel.currency)}.`,
      );
    }
    const days = excel.movements.map((m) => m.date).sort();
    const existing: ExistingMovement[] = [];
    if (days.length > 0) {
      const found = await this.transactions.findOnAccount(
        userId,
        accountId,
        `${days[0]}T00:00:00-03:00`,
        `${days[days.length - 1]}T23:59:59-03:00`,
      );
      for (const t of found) {
        existing.push({
          id: t.id,
          day: todayInBuenosAires(new Date(t.occurredAt)),
          type: t.type,
          amount: t.amount,
          description: t.description,
        });
      }
    }

    return { account, matched: matchMovements(excel.movements, existing) };
  }
}

function toRow(m: MatchedMovement): AccountMovementsImportRow {
  return {
    date: m.row.date,
    description: m.row.description,
    type: m.row.type,
    amount: m.row.amount,
    status: m.status,
    existing: m.existing
      ? {
          id: m.existing.id,
          type: m.existing.type,
          amount: m.existing.amount,
          description: m.existing.description,
        }
      : null,
    changes: m.changes,
    ambiguous: m.ambiguous,
  };
}
