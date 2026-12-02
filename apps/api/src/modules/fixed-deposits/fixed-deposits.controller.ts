import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Post,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type {} from 'multer';
import {
  type CreateAccountWithFixedDepositInput,
  createAccountWithFixedDepositSchema,
  type CreateFixedDepositInput,
  createFixedDepositSchema,
  type SettleFixedDepositInput,
  settleFixedDepositSchema,
} from '@monetro/shared';
import { z } from 'zod';
import { DomainError } from '../../common/domain-error.js';
import { UserId } from '../../common/user-id.decorator.js';
import { FixedDepositsApi } from './fixed-deposits.api.js';

const idSchema = z.uuid();
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const requireFile = (file: Express.Multer.File | undefined) => {
  if (!file) throw new DomainError('VALIDATION_ERROR', 'Subí el archivo de tenencia de activos.');
  return file.buffer;
};

@Controller('fixed-deposits')
export class FixedDepositsController {
  constructor(private readonly fixedDeposits: FixedDepositsApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.fixedDeposits.list(userId);
  }

  @Post()
  create(
    @UserId() userId: string,
    @Body({ schema: createFixedDepositSchema }) body: CreateFixedDepositInput,
  ) {
    return this.fixedDeposits.create(userId, body);
  }

  /** Alta de cuenta con un plazo fijo opcional (`fixedDeposit: null` crea solo la cuenta). */
  @Post('with-account')
  createAccountWithFixedDeposit(
    @UserId() userId: string,
    @Body({ schema: createAccountWithFixedDepositSchema }) body: CreateAccountWithFixedDepositInput,
  ) {
    return this.fixedDeposits.createAccountWithFixedDeposit(userId, body);
  }

  @Post(':id/settle')
  settle(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: settleFixedDepositSchema }) body: SettleFixedDepositInput,
  ) {
    return this.fixedDeposits.settle(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.fixedDeposits.remove(userId, id);
  }

  /** Vista previa: lee el archivo y muestra qué se va a crear. No escribe nada. */
  @Post('import/preview')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  preview(
    @UserId() userId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: unknown,
  ) {
    return this.fixedDeposits.previewImport(userId, requireFile(file), body);
  }

  /** Confirmación: valida el archivo otra vez en la API y crea todo o nada. */
  @Post('import')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_FILE_BYTES } }))
  import(
    @UserId() userId: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() body: unknown,
  ) {
    return this.fixedDeposits.importFile(userId, requireFile(file), body);
  }
}
