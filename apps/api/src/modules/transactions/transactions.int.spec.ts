import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('cuentas, categorías y movimientos', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  let otherAuth: { Authorization: string };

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
    patch: (url: string, body: object) =>
      request(app.getHttpServer()).patch(url).set(headers).send(body),
    delete: (url: string) => request(app.getHttpServer()).delete(url).set(headers),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('dueno');
    otherAuth = await signUp('otro');
  });
  afterAll(() => app.close());

  it('cada usuario arranca con sus categorías y no repite nombres', async () => {
    const { body } = await as(auth).get('/api/categories').expect(200);
    expect(body.map((c: { name: string }) => c.name)).toContain('Supermercado');
    const dup = await as(auth).post('/api/categories', { name: 'supermercado' }).expect(409);
    expect(dup.body.error.code).toBe('NAME_TAKEN');
    // Renombrar no le pisa el emoji.
    const super_ = body.find((c: { name: string }) => c.name === 'Supermercado');
    const renamed = (
      await as(auth).patch(`/api/categories/${super_.id}`, { name: 'Súper' }).expect(200)
    ).body;
    expect(renamed).toMatchObject({ name: 'Súper', emoji: '🛒' });
  });

  it('crea cuentas, tarjetas y movimientos, y calcula el saldo', async () => {
    const api = as(auth);
    const account = (
      await api
        .post('/api/accounts', { name: 'Santander', currency: 'ARS', initialBalance: '1000' })
        .expect(201)
    ).body;
    const card = (
      await api
        .post('/api/credit-cards', {
          accountId: account.id,
          name: 'Visa',
          brand: 'visa',
          level: 'gold',
          limit: '500000',
        })
        .expect(201)
    ).body;
    const [category] = (await api.get('/api/categories')).body;
    const tx = {
      type: 'expense',
      amount: '250.5',
      currency: 'ARS',
      description: 'Super',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
    };

    // Sin tarjeta, la moneda tiene que ser la de la cuenta.
    const mismatch = await api.post('/api/transactions', { ...tx, currency: 'USD' }).expect(422);
    expect(mismatch.body.error.code).toBe('CURRENCY_MISMATCH');

    const expense = (
      await api.post('/api/transactions', { ...tx, categoryId: category.id }).expect(201)
    ).body;
    expect(expense).toMatchObject({ amount: '250.5000', status: 'confirmed', source: 'manual' });
    await api.post('/api/transactions', { ...tx, type: 'income', amount: '100' }).expect(201);
    // Con tarjeta: dólares permitidos y no mueve el saldo de la cuenta.
    await api
      .post('/api/transactions', { ...tx, currency: 'USD', amount: '20', creditCardId: card.id })
      .expect(201);

    const balance = async () =>
      (await api.get('/api/reporting/account-balances')).body.find(
        (b: { accountId: string }) => b.accountId === account.id,
      ).balance;
    expect(Number(await balance())).toBe(849.5);

    // Un PATCH parcial no pisa los demás campos.
    const edited = (
      await api.patch(`/api/transactions/${expense.id}`, { description: 'Coto' }).expect(200)
    ).body;
    expect(edited).toMatchObject({
      description: 'Coto',
      amount: '250.5000',
      categoryId: category.id,
    });
    const accountEdited = (
      await api.patch(`/api/accounts/${account.id}`, { name: 'Santander ARS' }).expect(200)
    ).body;
    expect(accountEdited.initialBalance).toBe('1000.0000');

    await api.delete(`/api/transactions/${expense.id}`).expect(204);
    expect(Number(await balance())).toBe(1100);
    const list = (await api.get('/api/transactions?from=2026-11-01T00:00:00-03:00').expect(200))
      .body;
    expect(list.items).toHaveLength(2);
    expect(list.total).toBe(2);

    // Otro usuario no ve ni puede usar lo ajeno.
    const other = as(otherAuth);
    expect((await other.get('/api/accounts')).body).toEqual([]);
    expect((await other.get('/api/transactions')).body.items).toEqual([]);
    await other.post('/api/transactions', tx).expect(404);
    await other.patch(`/api/accounts/${account.id}`, { name: 'x' }).expect(404);
    await other.delete(`/api/credit-cards/${card.id}`).expect(404);

    // Borrar la cuenta borra sus tarjetas.
    await api.delete(`/api/accounts/${account.id}`).expect(204);
    expect((await api.get('/api/credit-cards')).body).toEqual([]);
    await api.post('/api/transactions', tx).expect(404);
  });
});
