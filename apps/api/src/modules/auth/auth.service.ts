import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import type { AuthResponse, LoginInput, RegisterInput, UserProfile } from '@monetro/shared';
import { jwtVerify, SignJWT } from 'jose';
import { DomainError } from '../../common/domain-error.js';
import { env } from '../../config/env.js';
import { CategoriesApi } from '../categories/index.js';
import { UsersApi } from '../users/index.js';
import { SessionsRepository } from './infrastructure/sessions.repository.js';

export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const ACCESS_TTL = '15m';
const secret = new TextEncoder().encode(env.JWT_SECRET);
const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const unauthorized = () => new DomainError('UNAUTHORIZED', 'Sesión inválida o vencida');

export interface IssuedSession extends AuthResponse {
  refreshToken: string;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersApi,
    private readonly categories: CategoriesApi,
    private readonly sessions: SessionsRepository,
  ) {}

  async register(input: RegisterInput) {
    const user = await this.users.register(input);
    await this.categories.createDefaults(user.id);
    return this.issue(user);
  }

  async login({ email, password }: LoginInput) {
    const user = await this.users.verifyCredentials(email, password);
    if (!user) throw new DomainError('INVALID_CREDENTIALS', 'Email o contraseña incorrectos');
    return this.issue(user);
  }

  /** Rota el refresh token. Si llega uno ya usado, lo trata como robado y cierra todas las sesiones del usuario. */
  async refresh(refreshToken: string) {
    const session = await this.sessions.findByTokenHash(sha256(refreshToken));
    if (!session || session.expiresAt < new Date()) throw unauthorized();
    if (session.revokedAt || !(await this.sessions.revoke(session.id))) {
      await this.sessions.revokeAllForUser(session.userId);
      throw unauthorized();
    }
    return this.issue(await this.users.getProfile(session.userId));
  }

  async logout(refreshToken: string) {
    const session = await this.sessions.findByTokenHash(sha256(refreshToken));
    if (session) await this.sessions.revoke(session.id);
  }

  /** Devuelve el id del usuario si el access token es válido. */
  async verifyAccessToken(token: string) {
    const payload = await jwtVerify(token, secret, { algorithms: ['HS256'] }).then(
      (r) => r.payload,
      () => null,
    );
    if (!payload?.sub) throw unauthorized();
    return payload.sub;
  }

  private async issue(user: UserProfile): Promise<IssuedSession> {
    const refreshToken = randomBytes(32).toString('base64url');
    await this.sessions.create(
      user.id,
      sha256(refreshToken),
      new Date(Date.now() + REFRESH_TTL_MS),
    );
    const accessToken = await new SignJWT()
      .setProtectedHeader({ alg: 'HS256' })
      .setSubject(user.id)
      .setIssuedAt()
      .setExpirationTime(ACCESS_TTL)
      .sign(secret);
    return { accessToken, refreshToken, user };
  }
}
