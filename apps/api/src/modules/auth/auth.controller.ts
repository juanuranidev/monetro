import { Body, Controller, HttpCode, Post, Req, Res } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import {
  type AuthResponse,
  type LoginInput,
  loginSchema,
  type RegisterInput,
  registerSchema,
} from '@monetro/shared';
import type { Request, Response } from 'express';
import { Public } from '../../common/user-id.decorator.js';
import { env } from '../../config/env.js';
import { AuthService, type IssuedSession, REFRESH_TTL_MS } from './auth.service.js';

const COOKIE = 'refresh_token';
const cookieOptions = {
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: 'strict',
  path: '/api/auth',
} as const;

@Public()
@Throttle({ default: { limit: 10, ttl: 60_000 } })
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Post('register')
  async register(
    @Body({ schema: registerSchema }) body: RegisterInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return withCookie(res, await this.auth.register(body));
  }

  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: LoginInput,
    @Res({ passthrough: true }) res: Response,
  ) {
    return withCookie(res, await this.auth.login(body));
  }

  // Cada recarga de la app pide un refresh: el límite del login (10/min) lo dejaría afuera enseguida.
  @Throttle({ default: { limit: 120, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    return withCookie(res, await this.auth.refresh(readCookie(req)));
  }

  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    await this.auth.logout(readCookie(req));
    res.clearCookie(COOKIE, cookieOptions);
  }
}

function readCookie(req: Request): string {
  const value: unknown = req.cookies?.[COOKIE];
  return typeof value === 'string' ? value : '';
}

function withCookie(res: Response, { refreshToken, ...body }: IssuedSession): AuthResponse {
  res.cookie(COOKIE, refreshToken, { ...cookieOptions, maxAge: REFRESH_TTL_MS });
  return body;
}
