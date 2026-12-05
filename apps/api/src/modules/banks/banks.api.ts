import { Injectable, type OnApplicationBootstrap } from '@nestjs/common';
import {
  BANK_CATALOG,
  type Bank,
  type CreateBankInput,
  createBankSchema,
} from '@monetro/shared';
import { and, asc, eq, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { banks } from './infrastructure/banks.schema.js';

type Row = typeof banks.$inferSelect;

const notFound = () => new DomainError('NOT_FOUND', 'Banco no encontrado');

const toBank = (row: Row): Bank => ({
  id: row.id,
  slug: row.slug,
  name: row.name,
  emoji: row.emoji,
  status: row.status,
  mailImport: row.mailImport,
  fixedDepositImport: row.fixedDepositImport,
});

@Injectable()
export class BanksApi implements OnApplicationBootstrap {
  constructor(@InjectDb() private readonly db: Db) {}

  /**
   * Carga o actualiza el catálogo al arrancar. Corre después de las migraciones, así que la tabla
   * ya existe. Es idempotente: se puede arrancar la app cuantas veces haga falta.
   */
  async onApplicationBootstrap() {
    for (const entry of BANK_CATALOG) {
      await this.db
        .insert(banks)
        .values({
          id: uuidv7(),
          userId: null,
          slug: entry.slug,
          name: entry.name,
          emoji: entry.emoji,
          status: entry.status,
          mailImport: entry.mailImport,
          fixedDepositImport: entry.fixedDepositImport,
        })
        .onConflictDoUpdate({
          target: banks.slug,
          targetWhere: sql`${banks.slug} is not null`,
          set: {
            name: entry.name,
            emoji: entry.emoji,
            status: entry.status,
            mailImport: entry.mailImport,
            fixedDepositImport: entry.fixedDepositImport,
            deletedAt: null,
            updatedAt: new Date(),
          },
        });
    }
  }

  /** Catálogo más los bancos propios del usuario. */
  async list(userId: string): Promise<Bank[]> {
    const rows = await this.db
      .select()
      .from(banks)
      .where(and(or(isNull(banks.userId), eq(banks.userId, userId)), isNull(banks.deletedAt)))
      .orderBy(asc(banks.name));
    return rows.map(toBank);
  }

  /** Un banco propio, creado por el usuario. Sin plantilla: no se importa nada de él. */
  async create(userId: string, input: CreateBankInput): Promise<Bank> {
    const data = createBankSchema.parse(input);
    const [row] = await this.db
      .insert(banks)
      .values({
        id: uuidv7(),
        userId,
        slug: null,
        name: data.name,
        emoji: data.emoji,
        status: 'propio',
        mailImport: false,
        fixedDepositImport: false,
      })
      .returning();
    return toBank(row!);
  }

  /** Banco que el usuario puede usar: del catálogo o suyo. */
  async assertAccessible(userId: string, id: string): Promise<Bank> {
    const [row] = await this.db
      .select()
      .from(banks)
      .where(
        and(
          eq(banks.id, id),
          or(isNull(banks.userId), eq(banks.userId, userId)),
          isNull(banks.deletedAt),
        ),
      );
    if (!row) throw notFound();
    return toBank(row);
  }

  /** Id de un banco del catálogo por su slug. */
  async idBySlug(slug: string): Promise<string | null> {
    const [row] = await this.db
      .select({ id: banks.id })
      .from(banks)
      .where(and(eq(banks.slug, slug), isNull(banks.deletedAt)));
    return row?.id ?? null;
  }

  /** Slugs del catálogo que importan mails. Sin esto no se busca ni se procesa ningún aviso de ese banco. */
  async mailImportSlugs(): Promise<string[]> {
    const rows = await this.db
      .select({ slug: banks.slug })
      .from(banks)
      .where(and(eq(banks.mailImport, true), isNull(banks.deletedAt), isNotNull(banks.slug)));
    return rows.map((r) => r.slug!);
  }

  /** Solo se importa plazos fijos de bancos con plantilla. Si no la tiene, no se procesa. */
  async assertFixedDepositImport(userId: string, id: string): Promise<Bank> {
    const bank = await this.assertAccessible(userId, id);
    if (!bank.fixedDepositImport) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'Este banco todavía no tiene plantilla de plazos fijos, cargalo a mano.',
      );
    }
    return bank;
  }
}
