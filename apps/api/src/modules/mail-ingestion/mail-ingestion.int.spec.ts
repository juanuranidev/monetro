import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { eq } from 'drizzle-orm';
import { v7 as uuidv7 } from 'uuid';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { encrypt } from '../../common/crypto.js';
import { DB, type Db } from '../../database/database.module.js';
import { mailboxes } from './infrastructure/mail.schema.js';
import { MailIngestionService } from './mail-ingestion.service.js';
import { BANK_PARSERS, type BankParser, type IncomingMail } from './parsers/bank-parser.js';

// Plantilla de prueba: "Compra $ 1234,50 tarjeta 4321" desde avisos@banco.test.
const fakeParser: BankParser = {
  id: 'fake',
  // Santander está en el catálogo con importación de mails: la plantilla se procesa.
  bankSlug: 'santander',
  senders: ['avisos@banco.test'],
  canParse: (m) => m.from === 'avisos@banco.test',
  parse: (m) => {
    const usd = /Débito USD ([\d.]+,\d{2})/.exec(m.text);
    if (usd)
      return {
        type: 'expense',
        amount: usd[1]!.replace(/\./g, '').replace(',', '.'),
        currency: 'USD',
        description: m.subject,
        occurredAt: m.date,
        cardLastFour: null,
      };
    const match = /Compra \$ ([\d.]+,\d{2}) tarjeta (\d{4})/.exec(m.text);
    if (!match) return null;
    return {
      type: 'expense',
      amount: match[1]!.replace(/\./g, '').replace(',', '.'),
      currency: 'ARS',
      description: m.subject,
      occurredAt: m.date,
      cardLastFour: match[2]!,
    };
  },
};

// Plantilla de un banco del catálogo que todavía no importa mails: nunca se procesa.
const galiciaParser: BankParser = {
  ...fakeParser,
  id: 'fake-galicia',
  bankSlug: 'galicia',
  senders: ['avisos@galicia.test'],
  canParse: (m) => m.from === 'avisos@galicia.test',
};

const mail = (over: Partial<IncomingMail>): IncomingMail => ({
  messageId: `<${uuidv7()}@banco.test>`,
  from: 'avisos@banco.test',
  subject: 'Consumo en COTO',
  date: new Date('2026-11-20T15:00:00-03:00'),
  text: 'Compra $ 1.234,50 tarjeta 4321',
  html: '',
  ...over,
});

describe('importación por mail', () => {
  let app: INestApplication;
  let auth: { Authorization: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(BANK_PARSERS)
      .useValue([fakeParser, galiciaParser])
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Mail',
        email: `mail-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('crea movimientos pendientes, asigna la tarjeta y no duplica', async () => {
    const account = (
      await http()
        .post('/api/accounts')
        .set(auth)
        .send({ name: 'Banco', currency: 'ARS' })
        .expect(201)
    ).body;
    const card = (
      await http()
        .post('/api/credit-cards')
        .set(auth)
        .send({
          accountId: account.id,
          name: 'Visa',
          brand: 'visa',
          level: 'gold',
          lastFour: '4321',
        })
        .expect(201)
    ).body;
    const userId = (await http().get('/api/users/me').set(auth)).body.id as string;

    const db = app.get<Db>(DB);
    const [mailbox] = await db
      .insert(mailboxes)
      .values({
        id: uuidv7(),
        userId,
        // Desactivada y con un dominio que no existe: el cron de una API corriendo nunca la va a sincronizar.
        email: 'casilla-de-prueba@example.com',
        enabled: false,
        passwordSealed: encrypt('abcdabcdabcdabcd'),
        defaultAccountId: account.id,
      })
      .returning();
    const service = app.get(MailIngestionService);

    const aviso = mail({});
    await service.ingest(mailbox!, aviso);
    await service.ingest(mailbox!, aviso); // mismo Message-ID: no se duplica
    await service.ingest(mailbox!, mail({ from: 'otro@banco.test' }));
    await service.ingest(mailbox!, mail({ text: 'Tu resumen ya está disponible' }));
    await service.ingest(mailbox!, mail({ text: 'Compra $ 99,00 tarjeta 9999' }));

    const txs = (await http().get('/api/transactions').set(auth).expect(200)).body.items;
    expect(txs).toHaveLength(1);
    const coto = txs.find((t: { amount: string }) => t.amount === '1234.5000');
    expect(coto).toMatchObject({
      status: 'pending_review',
      source: 'email',
      creditCardId: card.id,
    });
    // Consumo con tarjeta no cargada: no crea movimiento, queda pendiente hasta asignarla o descartarla.
    expect(txs.find((t: { amount: string }) => t.amount === '99.0000')).toBeUndefined();

    const imports = (await http().get('/api/mail/imports').set(auth).expect(200)).body.items;
    expect(imports.map((i: { status: string }) => i.status).sort()).toEqual([
      'ignored',
      'ignored',
      'imported',
      'pending_assignment',
    ]);
    const pendingImport = imports.find(
      (i: { status: string }) => i.status === 'pending_assignment',
    );
    expect(pendingImport.detail).toContain('9999');
    expect(pendingImport.movement).toMatchObject({ cardLastFour: '9999', type: 'expense' });

    // Asignar la tarjeta crea el movimiento en esa tarjeta, y el aviso deja de estar pendiente.
    const assigned = (
      await http()
        .post(`/api/mail/imports/${pendingImport.id}/assign`)
        .set(auth)
        .send({ accountId: account.id, creditCardId: card.id })
        .expect(201)
    ).body;
    expect(assigned).toMatchObject({
      creditCardId: card.id,
      accountId: account.id,
      amount: '99.0000',
    });
    await http()
      .post(`/api/mail/imports/${pendingImport.id}/assign`)
      .set(auth)
      .send({ accountId: account.id, creditCardId: card.id })
      .expect(404);

    // Descartar un pendiente: no crea movimiento.
    await service.ingest(
      mailbox!,
      mail({ messageId: '<8888@example.com>', text: 'Compra $ 55,00 tarjeta 8888' }),
    );
    const toDiscard = (await http().get('/api/mail/imports').set(auth)).body.items.find(
      (i: { status: string }) => i.status === 'pending_assignment',
    );
    await http().post(`/api/mail/imports/${toDiscard.id}/discard`).set(auth).expect(204);
    const discarded = (await http().get('/api/mail/imports').set(auth)).body.items.find(
      (i: { id: string }) => i.id === toDiscard.id,
    );
    expect(discarded).toMatchObject({ status: 'ignored', transactionId: null, movement: null });

    // Con la preferencia en "confirmed", lo importado queda confirmado.
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ importMode: 'confirmed' })
      .expect(200);
    await service.ingest(mailbox!, mail({ text: 'Compra $ 10,00 tarjeta 4321' }));
    const confirmed = (await http().get('/api/transactions').set(auth)).body.items.find(
      (t: { amount: string }) => t.amount === '10.0000',
    );
    expect(confirmed.status).toBe('confirmed');

    // El movimiento sabe de qué mail salió, con el texto leído y el link a Gmail.
    const origin = (await http().get(`/api/mail/origin/${coto.id}`).set(auth).expect(200)).body;
    expect(origin).toMatchObject({
      subject: 'Consumo en COTO',
      excerpt: 'Compra $ 1.234,50 tarjeta 4321',
    });
    expect(origin.gmailUrl).toContain('rfc822msgid');
    const manual = (
      await http()
        .post('/api/transactions')
        .set(auth)
        .send({
          type: 'expense',
          amount: '5',
          currency: 'ARS',
          description: 'a mano',
          occurredAt: '2026-11-20T12:00:00-03:00',
          accountId: account.id,
        })
        .expect(201)
    ).body;
    await http().get(`/api/mail/origin/${manual.id}`).set(auth).expect(404);

    // Las casillas nunca exponen la contraseña.
    const boxes = (await http().get('/api/mail/mailboxes').set(auth).expect(200)).body;
    expect(JSON.stringify(boxes)).not.toContain('abcdabcd');
    expect(boxes[0]).not.toHaveProperty('passwordSealed');
  });

  it('un aviso de débito en dólares va a la cuenta en dólares del mismo banco', async () => {
    const reg = await http()
      .post('/api/auth/register')
      .send({ name: 'Usd', email: `usd-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    const me = { Authorization: `Bearer ${reg.body.accessToken}` };
    const banks = (await http().get('/api/banks').set(me).expect(200)).body as {
      id: string;
      slug: string | null;
    }[];
    const bankId = banks.find((b) => b.slug === 'santander')!.id;
    const create = async (name: string, currency: 'ARS' | 'USD') =>
      (await http().post('/api/accounts').set(me).send({ name, currency, bankId }).expect(201))
        .body as { id: string };
    const pesos = await create('Caja de ahorro', 'ARS');
    const dolares = await create('Cuenta en dólares', 'USD');
    const userId = (await http().get('/api/users/me').set(me)).body.id as string;
    const db = app.get<Db>(DB);
    const [mailbox] = await db
      .insert(mailboxes)
      .values({
        id: uuidv7(),
        userId,
        email: 'casilla-usd@example.com',
        enabled: false,
        passwordSealed: encrypt('abcdabcdabcdabcd'),
        defaultAccountId: pesos.id,
      })
      .returning();
    const service = app.get(MailIngestionService);

    await service.ingest(mailbox!, mail({ text: 'Débito USD 25,00' }));
    const txs = (await http().get(`/api/transactions?accountId=${dolares.id}`).set(me).expect(200))
      .body.items;
    expect(txs).toHaveLength(1);
    expect(txs[0]).toMatchObject({ amount: '25.0000', currency: 'USD', accountId: dolares.id });

    // Con dos cuentas en dólares del banco no se adivina: queda para asignar a mano.
    await create('Otra en dólares', 'USD');
    await service.ingest(mailbox!, mail({ text: 'Débito USD 30,00' }));
    const after = (await http().get(`/api/transactions?accountId=${dolares.id}`).set(me)).body
      .items;
    expect(after).toHaveLength(1);
  });

  it('no procesa avisos de un banco que no importa mails', async () => {
    const service = app.get(MailIngestionService);
    const db = app.get<Db>(DB);
    const userId = (await http().get('/api/users/me').set(auth)).body.id as string;
    const [box] = await db.select().from(mailboxes).where(eq(mailboxes.userId, userId));

    await service.ingest(
      box!,
      mail({ from: 'avisos@galicia.test', messageId: '<galicia@example.com>' }),
    );
    const rows = (await http().get('/api/mail/imports').set(auth)).body.items as {
      from: string;
      status: string;
      detail: string | null;
    }[];
    expect(rows.find((r) => r.from === 'avisos@galicia.test')).toMatchObject({
      status: 'ignored',
      detail: 'No hay una plantilla disponible para este remitente',
    });
  });

  it('reprocesa un aviso ignorado: borra su registro y retrocede la última revisión', async () => {
    const service = app.get(MailIngestionService);
    const db = app.get<Db>(DB);
    const userId = (await http().get('/api/users/me').set(auth)).body.id as string;
    const [box] = await db.select().from(mailboxes).where(eq(mailboxes.userId, userId));
    const received = new Date('2026-11-01T12:00:00Z');
    await db
      .update(mailboxes)
      .set({ lastSyncAt: new Date('2026-11-20T00:00:00Z') })
      .where(eq(mailboxes.id, box!.id));

    const ignored = mail({
      messageId: '<reintento@example.com>',
      text: 'Tu resumen ya está disponible',
      date: received,
    });
    await service.ingest(box!, ignored);
    const before = (await http().get('/api/mail/imports').set(auth)).body.items as {
      id: string;
      status: string;
      receivedAt: string;
    }[];
    const row = before.find(
      (i) => i.status === 'ignored' && i.receivedAt === received.toISOString(),
    );
    expect(row).toBeTruthy();

    await http().post(`/api/mail/imports/${row!.id}/retry`).set(auth).expect(202);
    const after = (await http().get('/api/mail/imports').set(auth)).body.items as { id: string }[];
    expect(after.some((i) => i.id === row!.id)).toBe(false);
    const [moved] = await db.select().from(mailboxes).where(eq(mailboxes.id, box!.id));
    expect(moved!.lastSyncAt?.toISOString()).toBe(received.toISOString());

    // Un aviso ya importado no se reprocesa.
    const imported = before.find((i) => i.status === 'imported');
    if (imported) {
      await http().post(`/api/mail/imports/${imported.id}/retry`).set(auth).expect(400);
    }
  });

  it('el estado de mail cuenta los avisos por estado y no expone la contraseña', async () => {
    const imports = (await http().get('/api/mail/imports').set(auth).expect(200)).body.items as {
      status: string;
      receivedAt: string;
    }[];
    const status = (await http().get('/api/mail/status').set(auth).expect(200)).body as {
      lastEmailAt: string | null;
      counts: Record<string, number>;
      mailboxes: Record<string, unknown>[];
    };

    for (const key of ['imported', 'ignored', 'failed', 'pending_assignment']) {
      expect(status.counts[key]).toBe(imports.filter((i) => i.status === key).length);
    }
    const newest =
      imports
        .map((i) => i.receivedAt)
        .sort()
        .at(-1) ?? null;
    expect(status.lastEmailAt).toBe(newest);

    expect(status.mailboxes).toHaveLength(1);
    expect(Object.keys(status.mailboxes[0]!).sort()).toEqual(
      ['email', 'enabled', 'id', 'lastError', 'lastSyncAt'].sort(),
    );
    expect(JSON.stringify(status)).not.toMatch(/passwordSealed|appPassword/);
  });

  it('el estado de mail de otro usuario no muestra avisos ni casillas', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Otro',
        email: `mail-otro-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    const other = { Authorization: `Bearer ${res.body.accessToken}` };
    const status = (await http().get('/api/mail/status').set(other).expect(200)).body;
    expect(status).toEqual({
      lastEmailAt: null,
      counts: { imported: 0, ignored: 0, failed: 0, pending_assignment: 0 },
      mailboxes: [],
    });
  });
});
