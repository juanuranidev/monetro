import { Body, Controller, HttpCode, Post, UploadedFiles, UseInterceptors } from '@nestjs/common';
import { FileFieldsInterceptor } from '@nestjs/platform-express';
import { DomainError } from '../../common/domain-error.js';
import { UserId } from '../../common/user-id.decorator.js';
import { AccountImportApi } from './account-import.api.js';

const MAX_BYTES = 10 * 1024 * 1024;

type ImportBody = { status?: unknown; targetAccountId?: unknown; selected?: unknown; range?: unknown };

type Files = { statement?: Express.Multer.File[]; movements?: Express.Multer.File[] };

/** El resumen (PDF) es obligatorio; el Excel de movimientos es opcional. */
function readFiles(files: Files | undefined) {
  const statement = files?.statement?.[0];
  if (!statement) throw new DomainError('VALIDATION_ERROR', 'Subí el resumen de cuenta en PDF');
  if (!/\.pdf$/i.test(statement.originalname) && statement.mimetype !== 'application/pdf') {
    throw new DomainError('VALIDATION_ERROR', 'El resumen tiene que ser un PDF');
  }
  const movements = files?.movements?.[0];
  if (movements && !/\.xlsx$/i.test(movements.originalname)) {
    throw new DomainError('VALIDATION_ERROR', 'Los movimientos tienen que ser un Excel (.xlsx)');
  }
  return { statement: statement.buffer, movements: movements?.buffer };
}

const interceptor = FileFieldsInterceptor(
  [
    { name: 'statement', maxCount: 1 },
    { name: 'movements', maxCount: 1 },
  ],
  { limits: { fileSize: MAX_BYTES } },
);

@Controller('account-import')
export class AccountImportController {
  constructor(private readonly imports: AccountImportApi) {}

  @Post('preview')
  @HttpCode(200)
  @UseInterceptors(interceptor)
  preview(
    @UserId() userId: string,
    @UploadedFiles() files: Files | undefined,
    @Body() body: ImportBody,
  ) {
    const { statement, movements } = readFiles(files);
    return this.imports.preview(userId, statement, movements, body ?? {});
  }

  @Post('apply')
  @HttpCode(200)
  @UseInterceptors(interceptor)
  apply(
    @UserId() userId: string,
    @UploadedFiles() files: Files | undefined,
    @Body() body: ImportBody,
  ) {
    const { statement, movements } = readFiles(files);
    return this.imports.apply(userId, statement, movements, body?.status, body ?? {});
  }
}
