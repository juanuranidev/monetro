import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('gastos fijos', () => {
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
    auth = await signUp('rg-dueno');
    otherAuth = await signUp('rg-otro');
  });
  afterAll(() => app.close());

  const newAccount = async () =>
    (
      await as(auth)
        .post('/api/accounts', { name: 'Banco fijos', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body as { id: string };

  const base = (accountId: string, extra: object = {}) => ({
    name: 'Alquiler',
    amount: '873911',
    accountId,
    dayOfMonth: 5,
    startPeriod: '2026-01',
    ...extra,
  });

  it('crea el gasto fijo con la moneda de la cuenta y lo lista', async () => {
    const account = await newAccount();
    const { body } = await as(auth).post('/api/recurring-expenses', base(account.id)).expect(201);
    expect(body).toMatchObject({ name: 'Alquiler', amount: '873911.0000', currency: 'ARS' });
    const list = await as(auth).get('/api/recurring-expenses').expect(200);
    expect(list.body.map((e: { id: string }) => e.id)).toContain(body.id);
  });

  it('rechaza una vigencia que termina antes de empezar', async () => {
    const account = await newAccount();
    await as(auth)
      .post('/api/recurring-expenses', base(account.id, { endPeriod: '2025-12' }))
      .expect(400);
  });

  it('muestra en cada mes vigente lo que toca pagar, con el día y el estado', async () => {
    const account = await newAccount();
    await as(auth)
      .post(
        '/api/recurring-expenses',
        base(account.id, {
          name: 'Gimnasio',
          dayOfMonth: 31,
          startPeriod: '2026-02',
          endPeriod: '2026-03',
        }),
      )
      .expect(201);

    const feb = await as(auth)
      .get('/api/recurring-expenses/occurrences?period=2026-02')
      .expect(200);
    const gym = feb.body.find((o: { name: string }) => o.name === 'Gimnasio');
    expect(gym).toMatchObject({ period: '2026-02', dueDate: '2026-02-28', status: 'overdue' });

    // Antes del inicio no aparece, y después del fin tampoco.
    const jan = await as(auth)
      .get('/api/recurring-expenses/occurrences?period=2026-01')
      .expect(200);
    expect(jan.body.find((o: { name: string }) => o.name === 'Gimnasio')).toBeUndefined();
    const apr = await as(auth)
      .get('/api/recurring-expenses/occurrences?period=2026-04')
      .expect(200);
    expect(apr.body.find((o: { name: string }) => o.name === 'Gimnasio')).toBeUndefined();
  });

  it('edita con PATCH sin pisar los campos que no se envían', async () => {
    const account = await newAccount();
    const { body: created } = await as(auth)
      .post('/api/recurring-expenses', base(account.id))
      .expect(201);
    const { body } = await as(auth)
      .patch(`/api/recurring-expenses/${created.id}`, { amount: '900000' })
      .expect(200);
    expect(body).toMatchObject({ amount: '900000.0000', name: 'Alquiler', dayOfMonth: 5 });
  });

  it('no deja ver ni editar gastos de otro usuario', async () => {
    const account = await newAccount();
    const { body: created } = await as(auth)
      .post('/api/recurring-expenses', base(account.id))
      .expect(201);
    const list = await as(otherAuth).get('/api/recurring-expenses').expect(200);
    expect(list.body.map((e: { id: string }) => e.id)).not.toContain(created.id);
    await as(otherAuth).patch(`/api/recurring-expenses/${created.id}`, { name: 'x' }).expect(404);
    await as(otherAuth).delete(`/api/recurring-expenses/${created.id}`).expect(404);
  });

  it('borra sin que el gasto vuelva a aparecer en los meses', async () => {
    const account = await newAccount();
    const { body: created } = await as(auth)
      .post('/api/recurring-expenses', base(account.id))
      .expect(201);
    await as(auth).delete(`/api/recurring-expenses/${created.id}`).expect(204);
    const occ = await as(auth)
      .get('/api/recurring-expenses/occurrences?period=2026-06')
      .expect(200);
    expect(
      occ.body.find((o: { recurringExpenseId: string }) => o.recurringExpenseId === created.id),
    ).toBeUndefined();
  });
});
