import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
/** Marca una ruta como accesible sin access token. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Id del usuario autenticado; lo deja el guard de auth en `req.userId`. */
export const UserId = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) => ctx.switchToHttp().getRequest<{ userId: string }>().userId,
);
