import {
  type ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { ApiError, ErrorCode } from '@monetro/shared';
import type { Response } from 'express';
import { DomainError } from './domain-error.js';

const STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: HttpStatus.BAD_REQUEST,
  UNAUTHORIZED: HttpStatus.UNAUTHORIZED,
  INVALID_CREDENTIALS: HttpStatus.UNAUTHORIZED,
  EMAIL_TAKEN: HttpStatus.CONFLICT,
  NAME_TAKEN: HttpStatus.CONFLICT,
  CURRENCY_MISMATCH: HttpStatus.UNPROCESSABLE_ENTITY,
  MAIL_CONNECTION_FAILED: HttpStatus.UNPROCESSABLE_ENTITY,
  NOT_FOUND: HttpStatus.NOT_FOUND,
  TOO_MANY_REQUESTS: HttpStatus.TOO_MANY_REQUESTS,
  INTERNAL_ERROR: HttpStatus.INTERNAL_SERVER_ERROR,
};

const CODE_BY_STATUS: Partial<Record<number, ErrorCode>> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHORIZED',
  404: 'NOT_FOUND',
  429: 'TOO_MANY_REQUESTS',
};

/** Todas las respuestas de error salen con el formato `ApiError`. */
@Catch()
export class ErrorsFilter implements ExceptionFilter {
  private readonly logger = new Logger(ErrorsFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toApiError(exception);
    res.status(STATUS[body.error.code]).json(body);
  }

  private toApiError(exception: unknown): ApiError {
    if (exception instanceof DomainError) {
      return { error: { code: exception.code, message: exception.message } };
    }
    if (exception instanceof HttpException) {
      const issues = (exception.getResponse() as { issues?: ApiError['error']['issues'] }).issues;
      const code = CODE_BY_STATUS[exception.getStatus()];
      if (code) return { error: { code, message: exception.message, ...(issues && { issues }) } };
    }
    this.logger.error(exception);
    return { error: { code: 'INTERNAL_ERROR', message: 'Error interno' } };
  }
}
