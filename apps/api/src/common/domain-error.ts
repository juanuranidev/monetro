import type { ErrorCode } from '@monetro/shared';

/** Errores de negocio. El filtro global los traduce a HTTP según el código. */
export class DomainError extends Error {
  constructor(
    readonly code: ErrorCode,
    message: string,
  ) {
    super(message);
  }
}
