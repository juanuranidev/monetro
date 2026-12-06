import { Injectable } from '@nestjs/common';
import {
  type Category,
  type CategoryInput,
  categoryInputSchema,
  DEFAULT_CATEGORIES,
  type UpdateCategoryInput,
  updateCategorySchema,
} from '@monetro/shared';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../common/domain-error.js';
import { type Db, InjectDb } from '../../database/database.module.js';
import { categories } from './infrastructure/categories.schema.js';

const notFound = () => new DomainError('NOT_FOUND', 'Categoría no encontrada');
const toCategory = (row: typeof categories.$inferSelect): Category => ({
  id: row.id,
  name: row.name,
  icon: (row.icon as Category['icon']) ?? null,
  emoji: row.emoji,
  createdAt: row.createdAt.toISOString(),
});

/** Si el nombre choca con el índice único (sin distinguir mayúsculas), devuelve NAME_TAKEN. */
async function uniqueName<T>(op: Promise<T>) {
  try {
    return await op;
  } catch (e) {
    if ((e as { cause?: { code?: string } }).cause?.code === '23505') {
      throw new DomainError('NAME_TAKEN', 'Ya tenés una categoría con ese nombre');
    }
    throw e;
  }
}

@Injectable()
export class CategoriesApi {
  constructor(@InjectDb() private readonly db: Db) {}

  async list(userId: string) {
    const rows = await this.db
      .select()
      .from(categories)
      .where(and(eq(categories.userId, userId), isNull(categories.deletedAt)))
      .orderBy(asc(categories.name));
    return rows.map(toCategory);
  }

  async create(userId: string, input: CategoryInput) {
    const { name, emoji, icon } = categoryInputSchema.parse(input);
    const [row] = await uniqueName(
      this.db
        .insert(categories)
        .values({ id: uuidv7(), userId, name, emoji, icon: icon ?? null })
        .returning(),
    );
    return toCategory(row!);
  }

  async update(userId: string, id: string, input: UpdateCategoryInput) {
    const [row] = await uniqueName(
      this.db
        .update(categories)
        .set({ ...updateCategorySchema.parse(input), updatedAt: new Date() })
        .where(this.owned(userId, id))
        .returning(),
    );
    if (!row) throw notFound();
    return toCategory(row);
  }

  async remove(userId: string, id: string) {
    const [row] = await this.db
      .update(categories)
      .set({ deletedAt: new Date() })
      .where(this.owned(userId, id))
      .returning({ id: categories.id });
    if (!row) throw notFound();
  }

  // --- Para otros módulos

  async createDefaults(userId: string) {
    await this.db
      .insert(categories)
      .values(DEFAULT_CATEGORIES.map((c) => ({ id: uuidv7(), userId, ...c })));
  }

  async assertOwned(userId: string, id: string) {
    const [row] = await this.db
      .select({ id: categories.id })
      .from(categories)
      .where(this.owned(userId, id));
    if (!row) throw notFound();
  }

  private owned(userId: string, id: string) {
    return and(eq(categories.id, id), eq(categories.userId, userId), isNull(categories.deletedAt));
  }
}
