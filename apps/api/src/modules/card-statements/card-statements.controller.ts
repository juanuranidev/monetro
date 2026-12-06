import { Body, Controller, HttpCode, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { UserId } from '../../common/user-id.decorator.js';
import { DomainError } from '../../common/domain-error.js';
import { CardStatementsApi, parseRemoveIds } from './card-statements.api.js';

const MAX_BYTES = 5 * 1024 * 1024;

function requireFile(file: Express.Multer.File | undefined): Buffer {
  if (!file) throw new DomainError('VALIDATION_ERROR', 'Subí el Excel del resumen');
  if (/\.pdf$/i.test(file.originalname) || file.mimetype === 'application/pdf') {
    throw new DomainError(
      'VALIDATION_ERROR',
      'El PDF todavía no se puede leer: usá el Excel del resumen',
    );
  }
  return file.buffer;
}

/** La web manda las claves de los pagos a crear como texto JSON dentro del formulario multipart. */
function parsePaymentKeys(raw: unknown): string[] {
  let value = raw;
  if (typeof raw === 'string') {
    try {
      value = JSON.parse(raw);
    } catch {
      throw new DomainError('VALIDATION_ERROR', 'La lista de pagos a crear no es válida');
    }
  }
  return Array.isArray(value) ? value.filter((x): x is string => typeof x === 'string') : [];
}

@Controller('card-statements')
export class CardStatementsController {
  constructor(private readonly statements: CardStatementsApi) {}

  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  preview(
    @UserId() userId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: { range?: unknown },
  ) {
    return this.statements.preview(userId, requireFile(file), body?.range);
  }

  @Post('apply')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_BYTES } }))
  apply(
    @UserId() userId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: { removeIds?: unknown; createPayments?: unknown; range?: unknown },
  ) {
    const createPayments = parsePaymentKeys(body?.createPayments);
    return this.statements.apply(
      userId,
      requireFile(file),
      parseRemoveIds(body?.removeIds),
      createPayments,
      body?.range,
    );
  }
}
