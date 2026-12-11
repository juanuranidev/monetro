import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose. Archivos inventados (ver fixtures/generar.py).
const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));
const PDF = fixture('resumen-cuenta-inventado.pdf');
const XLSX_FILE = fixture('movimientos-cuenta-inventado.xlsx');
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('importación de cuenta desde archivos de Santander', () => {
  let app: INestApplication;

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };

  /** Sube el resumen y, opcionalmente, el Excel. */
  const upload = (
    headers: { Authorization: string },
    url: string,
    files: {
      statement?: { buf: Buffer; name: string; type: string };
      movements?: { buf: Buffer; name: string; type: string };
    },
    fields: Record<string, string> = {},
  ) => {
    let req = request(app.getHttpServer()).post(url).set(headers);
    if (files.statement)
      req = req.attach('statement', files.statement.buf, {
        filename: files.statement.name,
        contentType: files.statement.type,
      });
    if (files.movements)
      req = req.attach('movements', files.movements.buf, {
        filename: files.movements.name,
        contentType: files.movements.type,
      });
    for (const [k, v] of Object.entries(fields)) req = req.field(k, v);
    return req;
  };
  const statement = { buf: PDF, name: 'resumen.pdf', type: 'application/pdf' };
  const movements = { buf: XLSX_FILE, name: 'movimientos.xlsx', type: XLSX };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('vista previa: muestra cuenta, movimientos, plazo fijo y saldos, sin crear nada', async () => {
    const auth = await signUp('preview');
    const res = await upload(auth, '/api/account-import/preview', { statement, movements }).expect(
      200,
    );
    // El resumen de prueba tiene U$S 0,00: no ofrece crear una cuenta en dólares.
    expect(res.body.usdAccount).toBeNull();
    expect(res.body.account).toMatchObject({
      name: 'Santander',
      existingId: null,
      bankBalance: '1234567.8900',
      initialBalance: '2233367.3900',
      finalBalance: '1234567.8900',
    });
    // La constitución del plazo fijo en el Excel no se duplica: la crea la tabla de plazos.
    expect(res.body.counts).toEqual({
      movementsToCreate: 2,
      movementsSkipped: 1,
      fixedDepositsToCreate: 1,
      fixedDepositsSkipped: 0,
    });
    const accounts = await request(app.getHttpServer()).get('/api/accounts').set(auth).expect(200);
    expect(accounts.body).toEqual([]);
  });

  it('confirma: crea cuenta, movimientos y plazo fijo, y el saldo queda igual al del banco', async () => {
    const auth = await signUp('confirma');
    const res = await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      { status: 'confirmed' },
    ).expect(200);
    expect(res.body).toMatchObject({
      accountCreated: true,
      movementsCreated: 2,
      fixedDepositsCreated: 1,
    });

    const balances = await request(app.getHttpServer())
      .get('/api/reporting/account-balances')
      .set(auth)
      .expect(200);
    expect(balances.body).toEqual([{ accountId: res.body.accountId, balance: '1234567.8900' }]);

    const deposits = await request(app.getHttpServer())
      .get('/api/fixed-deposits')
      .set(auth)
      .expect(200);
    expect(deposits.body).toHaveLength(1);
    expect(deposits.body[0]).toMatchObject({ principal: '1000000.0000', tna: '25.0000' });
  });

  it('repetir la importación no duplica nada y reutiliza la cuenta', async () => {
    const auth = await signUp('repite');
    const first = await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      { status: 'confirmed' },
    ).expect(200);

    const preview = await upload(auth, '/api/account-import/preview', {
      statement,
      movements,
    }).expect(200);
    expect(preview.body.account).toMatchObject({
      existingId: first.body.accountId,
      initialBalance: null,
      finalBalance: null,
    });
    expect(preview.body.counts).toMatchObject({
      movementsToCreate: 0,
      fixedDepositsToCreate: 0,
      fixedDepositsSkipped: 1,
    });

    const again = await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      { status: 'pending_review' },
    ).expect(200);
    expect(again.body).toMatchObject({
      accountCreated: false,
      movementsCreated: 0,
      fixedDepositsCreated: 0,
    });
  });

  it('crea la tarjeta del resumen con sus consumos, y al repetir no la duplica', async () => {
    const auth = await signUp('tarjeta');
    const preview = await upload(auth, '/api/account-import/preview', { statement }).expect(200);
    expect(preview.body.cards).toMatchObject([
      { lastFour: '4242', brand: 'visa', existingId: null, limit: '1500000.0000' },
    ]);
    expect(preview.body.cards[0].consumptions).toHaveLength(3);

    const res = await upload(
      auth,
      '/api/account-import/apply',
      { statement },
      { status: 'confirmed' },
    ).expect(200);
    expect(res.body.cardsCreated).toBe(1);

    const cards = await request(app.getHttpServer()).get('/api/credit-cards').set(auth).expect(200);
    expect(cards.body).toMatchObject([
      { accountId: res.body.accountId, brand: 'visa', lastFour: '4242' },
    ]);
    const txs = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${res.body.accountId}&card=some`)
      .set(auth)
      .expect(200);
    expect(txs.body.items ?? txs.body).toHaveLength(3);

    const again = await upload(
      auth,
      '/api/account-import/apply',
      { statement },
      { status: 'confirmed' },
    ).expect(200);
    expect(again.body.cardsCreated).toBe(0);
  });

  it('sin CBU coincidente, ofrece las cuentas del mismo banco y carga en la elegida', async () => {
    const auth = await signUp('elige');
    const banks = (await request(app.getHttpServer()).get('/api/banks').set(auth).expect(200))
      .body as { id: string; slug: string | null }[];
    const santander = banks.find((b) => b.slug === 'santander')!;
    const other = await request(app.getHttpServer())
      .post('/api/accounts')
      .set(auth)
      .send({
        name: 'Mi caja',
        currency: 'ARS',
        initialBalance: '0',
        cbu: '0720000000000000000099',
        bankId: santander.id,
      })
      .expect(201);

    const preview = await upload(auth, '/api/account-import/preview', {
      statement,
      movements,
    }).expect(200);
    expect(preview.body.account).toMatchObject({ matchedByCbu: false, existingId: null });
    expect(preview.body.account.candidates).toEqual([
      { id: other.body.id, name: 'Mi caja', cbu: '0720000000000000000099' },
    ]);

    const into = await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      { status: 'confirmed', targetAccountId: other.body.id },
    ).expect(200);
    expect(into.body).toMatchObject({
      accountId: other.body.id,
      accountCreated: false,
      movementsCreated: 2,
      fixedDepositsCreated: 1,
    });
  });

  it('importa solo los movimientos elegidos', async () => {
    const auth = await signUp('elegidos');
    const res = await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      { status: 'confirmed', selected: '[0]' },
    ).expect(200);
    expect(res.body).toMatchObject({ accountCreated: true, movementsCreated: 1 });
  });

  it('no deja elegir una cuenta de otro banco', async () => {
    const auth = await signUp('otro-banco');
    const created = await request(app.getHttpServer())
      .post('/api/accounts')
      .set(auth)
      .send({ name: 'Efectivo', currency: 'ARS', initialBalance: '0' })
      .expect(201);
    await upload(
      auth,
      '/api/account-import/preview',
      { statement, movements },
      { targetAccountId: created.body.id },
    ).expect(400);
  });

  it('un archivo que no es un PDF o un Excel no crea nada', async () => {
    const auth = await signUp('invalido');
    await upload(auth, '/api/account-import/preview', {
      statement: { buf: Buffer.from('hola'), name: 'resumen.txt', type: 'text/plain' },
    }).expect(400);
    await upload(auth, '/api/account-import/apply', {
      statement,
      movements: { buf: Buffer.from('hola'), name: 'movimientos.csv', type: 'text/csv' },
    }).expect(400);
    const accounts = await request(app.getHttpServer()).get('/api/accounts').set(auth).expect(200);
    expect(accounts.body).toEqual([]);
  });
});
