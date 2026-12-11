import { Injectable } from '@nestjs/common';
import {
  type DashboardLayout,
  DEFAULT_DASHBOARD_LAYOUT,
  type MarkTutorialsSeenInput,
  type RegisterInput,
  type TutorialsState,
  type UserProfile,
  type UpdateProfileInput,
  type UpdateUserSettingsInput,
  type UserSettings,
} from '@monetro/shared';
import { eq } from 'drizzle-orm';
import { type Db, InjectDb } from '../../database/database.module.js';
import { users } from './infrastructure/users.schema.js';
import { hash, verify } from '@node-rs/argon2';
import { DomainError } from '../../common/domain-error.js';
import { migrateLayout } from './domain/dashboard-layout.js';
import { User } from './domain/user.js';
import { UsersRepository } from './infrastructure/users.repository.js';

// Se compara contra este hash cuando el email no existe, para no revelar por el tiempo de respuesta qué emails están registrados.
const DUMMY_HASH = await hash('monetro-dummy-password');

const emailTaken = () => new DomainError('EMAIL_TAKEN', 'Ya existe una cuenta con ese email');

@Injectable()
export class UsersApi {
  constructor(
    private readonly repo: UsersRepository,
    @InjectDb() private readonly db: Db,
  ) {}

  async register(input: RegisterInput): Promise<UserProfile> {
    if (await this.repo.findByEmail(input.email)) throw emailTaken();
    const user = User.register({ ...input, passwordHash: await hash(input.password) });
    try {
      await this.repo.insert(user);
    } catch (e) {
      // Dos registros simultáneos con el mismo email: el índice único frena al segundo.
      if ((e as { cause?: { code?: string } }).cause?.code === '23505') throw emailTaken();
      throw e;
    }
    return user.toProfile();
  }

  /** Devuelve el perfil si el email y la contraseña coinciden; si no, `null`. */
  async verifyCredentials(email: string, password: string): Promise<UserProfile | null> {
    const user = await this.repo.findByEmail(email);
    const ok = await verify(user?.passwordHash ?? DUMMY_HASH, password);
    return user && ok ? user.toProfile() : null;
  }

  async getSettings(id: string): Promise<UserSettings> {
    const [row] = await this.db
      .select({
        importMode: users.importMode,
        showUsdEquivalent: users.showUsdEquivalent,
        dateFormat: users.dateFormat,
        fullDescriptions: users.fullDescriptions,
        descriptionMaxChars: users.descriptionMaxChars,
        propagateTransferCategory: users.propagateTransferCategory,
        includeAccruedInterest: users.includeAccruedInterest,
        equivalentCurrency: users.equivalentCurrency,
        transferMatchMode: users.transferMatchMode,
        transferMatchDays: users.transferMatchDays,
        transferMatchDescription: users.transferMatchDescription,
        transferMatchKeywords: users.transferMatchKeywords,
      })
      .from(users)
      .where(eq(users.id, id));
    if (!row) throw new DomainError('NOT_FOUND', 'Usuario no encontrado');
    return row;
  }

  /** Cambia solo las preferencias que vienen en el body. */
  async updateSettings(id: string, input: UpdateUserSettingsInput): Promise<UserSettings> {
    const changes = Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined));
    await this.db
      .update(users)
      .set({ ...changes, updatedAt: new Date() })
      .where(eq(users.id, id));
    return this.getSettings(id);
  }

  async getDashboardLayout(id: string): Promise<DashboardLayout> {
    const [row] = await this.db
      .select({ layout: users.dashboardLayout })
      .from(users)
      .where(eq(users.id, id));
    return migrateLayout(row?.layout ?? DEFAULT_DASHBOARD_LAYOUT);
  }

  async updateDashboardLayout(id: string, layout: DashboardLayout): Promise<DashboardLayout> {
    await this.db
      .update(users)
      .set({ dashboardLayout: layout, updatedAt: new Date() })
      .where(eq(users.id, id));
    return layout;
  }

  async updateProfile(id: string, input: UpdateProfileInput): Promise<UserProfile> {
    await this.db
      .update(users)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(users.id, id));
    return this.getProfile(id);
  }

  async getTutorials(id: string): Promise<TutorialsState> {
    const [row] = await this.db
      .select({ seen: users.tutorialsSeen })
      .from(users)
      .where(eq(users.id, id));
    if (!row) throw new DomainError('NOT_FOUND', 'Usuario no encontrado');
    return { seen: row.seen };
  }

  /** Suma las claves a las ya vistas; no quita ninguna. */
  async markTutorialsSeen(id: string, input: MarkTutorialsSeenInput): Promise<TutorialsState> {
    const { seen } = await this.getTutorials(id);
    const next = [...new Set([...seen, ...input.keys])];
    await this.db
      .update(users)
      .set({ tutorialsSeen: next, updatedAt: new Date() })
      .where(eq(users.id, id));
    return { seen: next };
  }

  /** Vuelve a mostrar todos los tutoriales. */
  async resetTutorials(id: string): Promise<TutorialsState> {
    await this.db
      .update(users)
      .set({ tutorialsSeen: [], updatedAt: new Date() })
      .where(eq(users.id, id));
    return { seen: [] };
  }

  async getProfile(id: string): Promise<UserProfile> {
    const user = await this.repo.findById(id);
    if (!user) throw new DomainError('NOT_FOUND', 'Usuario no encontrado');
    return user.toProfile();
  }
}
