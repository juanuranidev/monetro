import { type CanActivate, type ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC } from '../../common/user-id.decorator.js';
import { AuthService } from './auth.service.js';

/** Guard global: toda ruta pide access token, salvo las marcadas con `@Public()`. */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext) {
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, [ctx.getHandler(), ctx.getClass()])) {
      return true;
    }
    const req = ctx.switchToHttp().getRequest<Request & { userId?: string }>();
    const [scheme, token] = req.headers.authorization?.split(' ') ?? [];
    req.userId = await this.auth.verifyAccessToken(scheme === 'Bearer' && token ? token : '');
    return true;
  }
}
