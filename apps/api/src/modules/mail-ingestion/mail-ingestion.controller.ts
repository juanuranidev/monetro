import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  type AssignImportInput,
  assignImportSchema,
  type ConnectMailboxInput,
  connectMailboxSchema,
  mailImportsQuerySchema,
  type MailImportsQuery,
  type UpdateMailboxInput,
  updateMailboxSchema,
} from '@monetro/shared';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { MailIngestionService } from './mail-ingestion.service.js';

const idSchema = z.uuid();

@Controller('mail')
export class MailIngestionController {
  constructor(private readonly mail: MailIngestionService) {}

  @Get('mailboxes')
  list(@UserId() userId: string) {
    return this.mail.list(userId);
  }

  // Cada intento prueba un login contra Gmail: se limita para no disparar bloqueos de Google.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('mailboxes')
  connect(
    @UserId() userId: string,
    @Body({ schema: connectMailboxSchema }) body: ConnectMailboxInput,
  ) {
    return this.mail.connect(userId, body);
  }

  @Patch('mailboxes/:id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateMailboxSchema }) body: UpdateMailboxInput,
  ) {
    return this.mail.update(userId, id, body);
  }

  @Delete('mailboxes/:id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.mail.remove(userId, id);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('mailboxes/:id/sync')
  @HttpCode(202)
  sync(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.mail.requestSync(userId, id);
  }

  @Get('origin/:transactionId')
  origin(
    @UserId() userId: string,
    @Param('transactionId', { schema: idSchema }) transactionId: string,
  ) {
    return this.mail.originOf(userId, transactionId);
  }

  @Get('status')
  status(@UserId() userId: string) {
    return this.mail.status(userId);
  }

  @Get('imports')
  imports(
    @UserId() userId: string,
    @Query({ schema: mailImportsQuerySchema }) query: MailImportsQuery,
  ) {
    return this.mail.listImports(userId, query);
  }

  @Post('imports/:id/retry')
  @HttpCode(202)
  retryImport(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.mail.retryImport(userId, id);
  }

  /** Asigna un aviso pendiente a una cuenta (débito) o a una tarjeta (crédito). */
  @Post('imports/:id/assign')
  assignImport(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: assignImportSchema }) body: AssignImportInput,
  ) {
    return this.mail.assignImport(userId, id, body);
  }

  /** Descarta un aviso pendiente: no crea movimiento. */
  @Post('imports/:id/discard')
  @HttpCode(204)
  discardImport(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.mail.discardImport(userId, id);
  }
}
