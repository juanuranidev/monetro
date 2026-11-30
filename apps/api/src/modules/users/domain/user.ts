import { emailSchema, type UserProfile } from '@monetro/shared';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../../common/domain-error.js';

export class User {
  private constructor(
    readonly id: string,
    readonly name: string,
    readonly email: string,
    readonly passwordHash: string,
    readonly avatar: string | null = null,
  ) {}

  static register(props: { name: string; email: string; passwordHash: string }) {
    const name = props.name.trim();
    if (!name) throw new DomainError('VALIDATION_ERROR', 'El nombre es obligatorio');
    const email = emailSchema.safeParse(props.email);
    if (!email.success) throw new DomainError('VALIDATION_ERROR', 'El email no es válido');
    return new User(uuidv7(), name, email.data, props.passwordHash);
  }

  static restore(row: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    avatar: string | null;
  }) {
    return new User(row.id, row.name, row.email, row.passwordHash, row.avatar);
  }

  toProfile(): UserProfile {
    return { id: this.id, name: this.name, email: this.email, avatar: this.avatar };
  }
}
