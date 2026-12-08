import {
  Body,
  Controller,
  HttpCode,
  Param,
  Post,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import { FileFieldsInterceptor, FileInterceptor } from '@nestjs/platform-express';
import { z } from 'zod';
import { DomainError } from '../../common/domain-error.js';
import { UserId } from '../../common/user-id.decorator.js';
import { AccountImportApi } from './account-import.api.js';
import { AccountMovementsImportApi } from './account-movements-import.api.js';

const MAX_BYTES = 10 * 1024 * 1024;

type ImportBody = { status?: unknown; targetAccountId?: unknown; selected?: unknown };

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

const idSchema = z.uuid();

@Controller('account-import')
export class AccountImportController {
  constructor(
    private readonly imports: AccountImportApi,
    private readonly movements: AccountMovementsImportApi,
  ) {}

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

  /** Excel de movimientos a una cuenta de Santander ya creada: vista previa, sin escribir nada. */
  @Post('accounts/:accountId/movements/preview')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('movements', { limits: { fileSize: MAX_BYTES } }))
  previewMovements(
    @UserId() userId: string,
    @Param('accountId', { schema: idSchema }) accountId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
  ) {
    return this.movements.preview(userId, accountId, readMovementsFile(file));
  }

  /** Aplica la importación. Sin valores: crea los faltantes con reglas y no toca los modificados. */
  @Post('accounts/:accountId/movements/apply')
  @HttpCode(200)
  @UseInterceptors(FileInterceptor('movements', { limits: { fileSize: MAX_BYTES } }))
  applyMovements(
    @UserId() userId: string,
    @Param('accountId', { schema: idSchema }) accountId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: Record<string, unknown> | undefined,
  ) {
    return this.movements.apply(userId, accountId, readMovementsFile(file), {
      createMissing: body?.createMissing !== 'false',
      replaceModified: body?.replaceModified === 'true',
      applyRules: body?.applyRules !== 'false',
    });
  }
}

function readMovementsFile(file: Express.Multer.File | undefined): Buffer {
  if (!file) throw new DomainError('VALIDATION_ERROR', 'Subí el Excel de movimientos (.xlsx)');
  if (!/\.xlsx$/i.test(file.originalname)) {
    throw new DomainError('VALIDATION_ERROR', 'Los movimientos tienen que ser un Excel (.xlsx)');
  }
  return file.buffer;
}
