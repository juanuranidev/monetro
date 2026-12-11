import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose. Excel inventado (ver fixtures/generar.py).
const EXCEL = readFileSync(
  fileURLToPath(new URL('./fixtures/movimientos-cuenta-inventado.xlsx', import.meta.url)),
);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

type Row = {
  date: string;
  description: string;
  type: 'income' | 'expense';
  amount: string;
  status: string;
  existing: { id: string; amount: string; description: string } | null;
};

describe('importación de movimientos desde Excel a una cuenta de Santander', () => {
  let app: INestApplication;

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };

  const bankId = async (auth: { Authorization: string }, slug: string) => {
    const banks = (await request(app.getHttpServer()).get('/api/banks').set(auth).expect(200))
      .body as { id: string; slug: string | null }[];
    return banks.find((b) => b.slug === slug)!.id;
  };

  const createAccount = async (auth: { Authorization: string }, bank: string) =>
    (
      await request(app.getHttpServer())
        .post('/api/accounts')
        .set(auth)
        .send({
          name: 'Caja de prueba',
          currency: 'ARS',
          initialBalance: '0',
          cbu: `0720${String(Date.now()).padStart(18, '0')}`,
          bankId: bank,
        })
        .expect(201)
    ).body as { id: string };

  const movementsUrl = (accountId: string, action: 'preview' | 'apply') =>
    `/api/account-import/accounts/${accountId}/movements/${action}`;

  const preview = async (auth: { Authorization: string }, accountId: string) =>
    (
      await request(app.getHttpServer())
        .post(movementsUrl(accountId, 'preview'))
        .set(auth)
        .attach('movements', EXCEL, { filename: 'movimientos.xlsx', contentType: XLSX })
        .expect(200)
    ).body as {
      counts: { create: number; identical: number; modified: number };
      rows: Row[];
    };

  const apply = (auth: { Authorization: string }, accountId: string, replaceModified: boolean) =>
    request(app.getHttpServer())
      .post(movementsUrl(accountId, 'apply'))
      .set(auth)
      .field('replaceModified', String(replaceModified))
      .attach('movements', EXCEL, { filename: 'movimientos.xlsx', contentType: XLSX });

  /** Carga un movimiento existente en la cuenta, igual a una fila del Excel (o con un cambio). */
  const seed = (
    auth: { Authorization: string },
    accountId: string,
    row: Pick<Row, 'date' | 'type' | 'amount' | 'description'>,
    change: Partial<Pick<Row, 'amount' | 'description'>> = {},
  ) =>
    request(app.getHttpServer())
      .post('/api/transactions')
      .set(auth)
      .send({
        type: row.type,
        amount: change.amount ?? row.amount,
        currency: 'ARS',
        description: change.description ?? row.description,
        occurredAt: `${row.date}T12:00:00-03:00`,
        accountId,
        creditCardId: null,
      })
      .expect(201);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('vista previa: faltantes, iguales y modificados, sin escribir nada', async () => {
    const auth = await signUp('mov-preview');
    const accountId = (await createAccount(auth, await bankId(auth, 'santander'))).id;
    const empty = await preview(auth, accountId);
    const [igual, modificado] = empty.rows;
    expect(empty.counts.create).toBe(empty.rows.length);

    await seed(auth, accountId, igual!);
    await seed(auth, accountId, modificado!, { amount: '999999.0000' });

    const res = await preview(auth, accountId);
    expect(res.counts).toEqual({
      create: empty.rows.length - 2,
      identical: 1,
      modified: 1,
    });
    expect(res.rows[0]).toMatchObject({ status: 'identical', changes: [] });
    expect(res.rows[1]).toMatchObject({ status: 'modified', changes: ['amount'] });
  });

  it('sin reemplazar: crea los faltantes y deja los modificados como están', async () => {
    const auth = await signUp('mov-sin');
    const accountId = (await createAccount(auth, await bankId(auth, 'santander'))).id;
    const first = await preview(auth, accountId);
    const [igual, modificado] = first.rows;
    await seed(auth, accountId, igual!);
    await seed(auth, accountId, modificado!, { description: 'DESCRIPCION VIEJA' });

    const res = await apply(auth, accountId, false).expect(200);
    expect(res.body).toEqual({ created: first.rows.length - 2, replaced: 0, identical: 1 });

    const after = await preview(auth, accountId);
    expect(after.counts).toEqual({ create: 0, identical: first.rows.length - 1, modified: 1 });
    expect(after.rows[1]).toMatchObject({
      status: 'modified',
      existing: { description: 'DESCRIPCION VIEJA' },
    });

    const list = (
      await request(app.getHttpServer())
        .get(`/api/transactions?accountId=${accountId}&limit=100`)
        .set(auth)
        .expect(200)
    ).body as { items: { source: string; status: string }[] };
    const imported = list.items.filter((t) => t.source === 'statement');
    expect(imported).toHaveLength(first.rows.length - 2);
    expect(imported.every((t) => t.status === 'confirmed')).toBe(true);
  });

  it('con reemplazar: actualiza los modificados y no vuelve a crearlos', async () => {
    const auth = await signUp('mov-reemplaza');
    const accountId = (await createAccount(auth, await bankId(auth, 'santander'))).id;
    const first = await preview(auth, accountId);
    const [igual, modificado] = first.rows;
    await seed(auth, accountId, igual!);
    await seed(auth, accountId, modificado!, { amount: '999999.0000' });

    const res = await apply(auth, accountId, true).expect(200);
    expect(res.body).toEqual({
      created: first.rows.length - 2,
      replaced: 1,
      identical: 1,
    });

    const after = await preview(auth, accountId);
    expect(after.counts).toEqual({ create: 0, identical: first.rows.length, modified: 0 });
  });

  it('las opciones apagan la creación y las reglas', async () => {
    const auth = await signUp('mov-opciones');
    const accountId = (await createAccount(auth, await bankId(auth, 'santander'))).id;
    const { rows } = await preview(auth, accountId);
    await request(app.getHttpServer())
      .post('/api/rules')
      .set(auth)
      .send({
        name: 'Renombra',
        conditions: [{ field: 'description', operator: 'contains', value: 'prueba' }],
        actions: [{ type: 'set_description', value: 'RENOMBRADO' }],
      })
      .expect(201);

    const nothing = await apply(auth, accountId, false).field('createMissing', 'false').expect(200);
    expect(nothing.body.created).toBe(0);

    await apply(auth, accountId, false).field('applyRules', 'false').expect(200);
    expect((await preview(auth, accountId)).counts).toEqual({
      create: 0,
      identical: rows.length,
      modified: 0,
    });
  });

  it('rechaza una cuenta que no es de Santander', async () => {
    const auth = await signUp('mov-otro-banco');
    const banks = (await request(app.getHttpServer()).get('/api/banks').set(auth).expect(200))
      .body as { id: string; slug: string | null }[];
    const other = banks.find((b) => b.slug === 'mercadopago')!;
    const accountId = (await createAccount(auth, other.id)).id;
    const res = await request(app.getHttpServer())
      .post(movementsUrl(accountId, 'preview'))
      .set(auth)
      .attach('movements', EXCEL, { filename: 'movimientos.xlsx', contentType: XLSX })
      .expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('no mezcla monedas: el Excel en pesos no entra en una cuenta en dólares', async () => {
    const auth = await signUp('mov-dolares');
    const usd = (
      await request(app.getHttpServer())
        .post('/api/accounts')
        .set(auth)
        .send({
          name: 'Cuenta en dólares',
          currency: 'USD',
          initialBalance: '0',
          bankId: await bankId(auth, 'santander'),
        })
        .expect(201)
    ).body as { id: string };
    const res = await request(app.getHttpServer())
      .post(movementsUrl(usd.id, 'preview'))
      .set(auth)
      .attach('movements', EXCEL, { filename: 'movimientos.xlsx', contentType: XLSX })
      .expect(400);
    expect(res.body.error.message).toContain('pesos');
    expect(res.body.error.message).toContain('dólares');
  });
  it('exige un Excel (.xlsx)', async () => {
    const auth = await signUp('mov-sin-archivo');
    const accountId = (await createAccount(auth, await bankId(auth, 'santander'))).id;
    await request(app.getHttpServer())
      .post(movementsUrl(accountId, 'preview'))
      .set(auth)
      .expect(400);
  });
});
