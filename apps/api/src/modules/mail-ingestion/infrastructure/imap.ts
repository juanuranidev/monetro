import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import type { IncomingMail } from '../parsers/bank-parser.js';

const GMAIL = { host: 'imap.gmail.com', port: 993, secure: true } as const;

const client = (email: string, password: string) =>
  new ImapFlow({ ...GMAIL, auth: { user: email, pass: password }, logger: false });

/** Prueba usuario y contraseña de aplicación. Devuelve el error de IMAP si falla. */
export async function verifyLogin(email: string, password: string) {
  const imap = client(email, password);
  try {
    await imap.connect();
    await imap.logout();
    return null;
  } catch (e) {
    return (e as { responseText?: string }).responseText ?? (e as Error).message;
  }
}

export async function toIncomingMail(source: Buffer, fallbackId: string): Promise<IncomingMail> {
  const parsed = await simpleParser(source);
  return {
    messageId: parsed.messageId ?? fallbackId,
    from: parsed.from?.value[0]?.address?.toLowerCase() ?? '',
    subject: parsed.subject ?? '',
    date: parsed.date ?? new Date(),
    text: parsed.text ?? '',
    html: typeof parsed.html === 'string' ? parsed.html : '',
  };
}

/**
 * Recorre los mails de la bandeja de entrada de esos remitentes desde `since`.
 * `seen` permite saltear lo ya procesado sin bajar el contenido.
 */
export async function* fetchMails(
  email: string,
  password: string,
  senders: string[],
  since: Date,
  seen: (messageId: string) => Promise<boolean>,
): AsyncGenerator<IncomingMail> {
  if (senders.length === 0) return;
  const imap = client(email, password);
  await imap.connect();
  const lock = await imap.getMailboxLock('INBOX');
  try {
    const query =
      senders.length === 1
        ? { since, from: senders[0] }
        : { since, or: senders.map((from) => ({ from })) };
    const uids = (await imap.search(query, { uid: true })) || [];
    for (const uid of uids) {
      const head = await imap.fetchOne(String(uid), { envelope: true }, { uid: true });
      const messageId = (head && head.envelope?.messageId) || `uid-${uid}@${email}`;
      if (await seen(messageId)) continue;
      const full = await imap.fetchOne(String(uid), { source: true }, { uid: true });
      if (full && full.source) yield await toIncomingMail(full.source, messageId);
    }
  } finally {
    lock.release();
    await imap.logout().catch(() => {});
  }
}
