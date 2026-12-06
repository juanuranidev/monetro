import { Injectable } from '@nestjs/common';
import { MailIngestionService } from './mail-ingestion.service.js';

/** Lo que otros módulos pueden pedirle a mail-ingestion. */
@Injectable()
export class MailIngestionApi {
  constructor(private readonly mail: MailIngestionService) {}

  mailboxesForAccount(userId: string, accountId: string) {
    return this.mail.mailboxesForAccount(userId, accountId);
  }

  removeMailboxesForAccount(userId: string, accountId: string) {
    return this.mail.removeForAccount(userId, accountId);
  }
}
