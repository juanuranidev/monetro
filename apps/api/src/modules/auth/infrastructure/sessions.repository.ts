import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { type Db, InjectDb } from '../../../database/database.module.js';
import { sessions } from './sessions.schema.js';

@Injectable()
export class SessionsRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async create(userId: string, tokenHash: string, expiresAt: Date) {
    await this.db.insert(sessions).values({ id: uuidv7(), userId, tokenHash, expiresAt });
  }

  async findByTokenHash(tokenHash: string) {
    const [row] = await this.db.select().from(sessions).where(eq(sessions.tokenHash, tokenHash));
    return row;
  }

  /** Revoca la sesión solo si seguía activa y devuelve si lo hizo, así dos refresh simultáneos no pasan los dos. */
  async revoke(id: string) {
    const rows = await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.id, id), isNull(sessions.revokedAt)))
      .returning({ id: sessions.id });
    return rows.length > 0;
  }

  async revokeAllForUser(userId: string) {
    await this.db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));
  }
}
