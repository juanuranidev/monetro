import { Injectable } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { type Db, InjectDb } from '../../../database/database.module.js';
import { User } from '../domain/user.js';
import { users } from './users.schema.js';

@Injectable()
export class UsersRepository {
  constructor(@InjectDb() private readonly db: Db) {}

  async insert(user: User) {
    await this.db.insert(users).values({
      id: user.id,
      name: user.name,
      email: user.email,
      passwordHash: user.passwordHash,
    });
  }

  async findByEmail(email: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.email, email), isNull(users.deletedAt)));
    return row && User.restore(row);
  }

  async findById(id: string) {
    const [row] = await this.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)));
    return row && User.restore(row);
  }
}
