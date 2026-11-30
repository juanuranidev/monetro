import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { todayInBuenosAires } from '@monetro/shared';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

const fixture = (name: string) =>
  fileURLToPath(new URL(`./parsers/fixtures/${name}`, import.meta.url));

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('plazos fijos', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  let otherAuth: { Authorization: string };
  let santanderId: string;

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };
  const as = (headers: { Authorization: string }) => ({
    get: (url: string) => request(app.getHttpServer()).get(url).set(headers),
    post: (url: string, body: object) =>
      request(app.getHttpServer()).post(url).set(headers).send(body),
    delete: (url: string) => request(app.getHttpServer()).delete(url).set(headers),
  });
  const balanceOf = async (headers: { Authorization: string }, accountId: string) => {
    const { body } = await as(headers).get('/api/reporting/account-balances').expect(200);
    return Number(body.find((b: { accountId: string }) => b.accountId === accountId).balance);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('pf-dueno');
    otherAuth = await signUp('pf-otro');
    santanderId = (await as(auth).get('/api/banks').expect(200)).body.find(
      (b: { slug: string }) => b.slug === 'santander',
    ).id;
  });
  afterAll(() => app.close());

  const newAccount = async (initialBalance = '1000000', bankId: string | null = null) =>
    (
      await as(auth)
        .post('/api/accounts', { name: 'Banco Ejemplo', currency: 'ARS', initialBalance, bankId })
        .expect(201)
    ).body as { id: string };

  it('crea el plazo fijo con su salida de la cuenta, fuera de estadísticas', async () => {
    const account = await newAccount();
    const today = todayInBuenosAires();
    const fd = (
      await as(auth)
        .post('/api/fixed-deposits', {
          accountId: account.id,
          principal: '400000',
          tna: '30',
          startDate: addDays(today, -10),
          maturityDate: addDays(today, 100),
        })
        .expect(201)
    ).body;

    expect(fd).toMatchObject({ status: 'vigente', currency: 'ARS', accountName: 'Banco Ejemplo' });
    // Devengó 10 días: 400.000 × 30% × 10 / 365 = 3.287,6712
    expect(Number(fd.interest)).toBeCloseTo(3287.6712, 3);
    expect(Number(fd.value)).toBeCloseTo(403287.6712, 3);
    // La cuenta baja por el capital colocado.
    expect(await balanceOf(auth, account.id)).toBe(600000);
    // La salida no cuenta en las estadísticas.
    const { body: page } = await as(auth)
      .get(`/api/transactions?accountId=${account.id}`)
      .expect(200);
    expect(page.items[0]).toMatchObject({ type: 'expense', amount: '400000.0000', excludeFromStats: true });
  });

  it('no carga dos veces el mismo plazo fijo', async () => {
    const account = await newAccount();
    const today = todayInBuenosAires();
    const body = {
      accountId: account.id,
      principal: '100000',
      tna: '20',
      startDate: addDays(today, -5),
      maturityDate: addDays(today, 50),
    };
    await as(auth).post('/api/fixed-deposits', body).expect(201);
    const dup = await as(auth).post('/api/fixed-deposits', body).expect(409);
    expect(dup.body.error.code).toBe('NAME_TAKEN');
  });

  it('no cobra antes del vencimiento y sí cobra después, con la entrada fuera de estadísticas', async () => {
    const account = await newAccount('0', santanderId);
    const today = todayInBuenosAires();
    const vigente = (
      await as(auth)
        .post('/api/fixed-deposits', {
          accountId: account.id,
          principal: '1000',
          tna: '10',
          startDate: addDays(today, -30),
          maturityDate: addDays(today, 30),
        })
        .expect(201)
    ).body;
    const early = await as(auth)
      .post(`/api/fixed-deposits/${vigente.id}/settle`, { amount: '1010' })
      .expect(400);
    expect(early.body.error.code).toBe('VALIDATION_ERROR');
    // El plazo fijo lleva el banco de su cuenta de origen.
    expect(vigente).toMatchObject({ bankId: santanderId, bankName: 'Banco Santander' });

    const vencido = (
      await as(auth)
        .post('/api/fixed-deposits', {
          accountId: account.id,
          principal: '1000',
          tna: '10',
          startDate: addDays(today, -60),
          maturityDate: addDays(today, -1),
        })
        .expect(201)
    ).body;
    expect(vencido.status).toBe('vencido');

    const cobrado = (
      await as(auth)
        .post(`/api/fixed-deposits/${vencido.id}/settle`, { amount: '1016.4384' })
        .expect(201)
    ).body;
    expect(cobrado).toMatchObject({ status: 'cobrado', value: '0.0000', settledAmount: '1016.4384' });
    // Entra el cobro como ingreso de la cuenta, fuera de estadísticas.
    const { body: page } = await as(auth)
      .get(`/api/transactions?accountId=${account.id}`)
      .expect(200);
    const income = page.items.find((t: { type: string }) => t.type === 'income');
    expect(income).toMatchObject({ amount: '1016.4384', excludeFromStats: true });
  });

  it('borrar el plazo fijo borra sus movimientos y devuelve el saldo', async () => {
    const account = await newAccount('5000');
    const today = todayInBuenosAires();
    const fd = (
      await as(auth)
        .post('/api/fixed-deposits', {
          accountId: account.id,
          principal: '2000',
          tna: '5',
          startDate: addDays(today, -1),
          maturityDate: addDays(today, 90),
        })
        .expect(201)
    ).body;
    expect(await balanceOf(auth, account.id)).toBe(3000);
    await as(auth).delete(`/api/fixed-deposits/${fd.id}`).expect(204);
    expect(await balanceOf(auth, account.id)).toBe(5000);
    const list = (await as(auth).get('/api/fixed-deposits').expect(200)).body;
    expect(list.find((f: { id: string }) => f.id === fd.id)).toBeUndefined();
  });

  it('el dashboard trae los plazos fijos vigentes en la moneda pedida', async () => {
    const today = todayInBuenosAires();
    const { body } = await as(auth)
      .get(`/api/reporting/dashboard?currency=ARS&from=${today.slice(0, 7)}-01&to=${today}`)
      .expect(200);
    expect(body.fixedDeposits.items.length).toBeGreaterThan(0);
    expect(body.fixedDeposits.items[0]).toMatchObject({ bankName: 'Banco Ejemplo' });
  });

  it('importa el archivo: vista previa sin crear nada, y confirmación que crea todo', async () => {
    const account = await newAccount('0', santanderId);
    const list = async () => (await as(auth).get('/api/fixed-deposits').expect(200)).body as unknown[];
    const before = (await list()).length;

    const preview = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import/preview')
      .set(auth)
      .field('bankId', santanderId).field('accountId', account.id)
      .attach('file', fixture('tenencia-ejemplo.xlsx'))
      .expect(201);
    expect(preview.body.errors).toEqual([]);
    expect(preview.body.rows).toHaveLength(2);
    expect(preview.body.rows[0]).toMatchObject({ principal: '1000000.0000', tna: '30.0000', startDate: '2026-10-01', maturityDate: '2027-04-01' });
    expect((await list()).length).toBe(before);

    const imported = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import')
      .set(auth)
      .field('bankId', santanderId).field('accountId', account.id)
      .attach('file', fixture('tenencia-ejemplo.xlsx'))
      .expect(201);
    expect(imported.body).toEqual({ created: 2, skipped: 0 });
    expect((await list()).length).toBe(before + 2);

    // Volver a importar no duplica.
    const again = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import')
      .set(auth)
      .field('bankId', santanderId).field('accountId', account.id)
      .attach('file', fixture('tenencia-ejemplo.xlsx'))
      .expect(201);
    expect(again.body).toEqual({ created: 0, skipped: 2 });
  });

  it('si el archivo tiene una fila que no se lee, no crea nada', async () => {
    const account = await newAccount('0', santanderId);
    const list = async () => (await as(auth).get('/api/fixed-deposits').expect(200)).body as unknown[];
    const before = (await list()).length;

    const preview = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import/preview')
      .set(auth)
      .field('bankId', santanderId).field('accountId', account.id)
      .attach('file', fixture('tenencia-con-error.xlsx'))
      .expect(201);
    expect(preview.body.errors).toEqual([{ line: 5, message: 'No pude leer fecha de vencimiento' }]);

    const rejected = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import')
      .set(auth)
      .field('bankId', santanderId).field('accountId', account.id)
      .attach('file', fixture('tenencia-con-error.xlsx'))
      .expect(400);
    expect(rejected.body.error.code).toBe('VALIDATION_ERROR');
    expect((await list()).length).toBe(before);
  });

  it('no deja ver ni cobrar plazos fijos de otro usuario', async () => {
    const account = await newAccount();
    const today = todayInBuenosAires();
    const fd = (
      await as(auth)
        .post('/api/fixed-deposits', {
          accountId: account.id,
          principal: '100',
          tna: '10',
          startDate: addDays(today, -60),
          maturityDate: addDays(today, -1),
        })
        .expect(201)
    ).body;
    await as(otherAuth).post(`/api/fixed-deposits/${fd.id}/settle`, { amount: '101' }).expect(404);
    await as(otherAuth).delete(`/api/fixed-deposits/${fd.id}`).expect(404);
  });
});
