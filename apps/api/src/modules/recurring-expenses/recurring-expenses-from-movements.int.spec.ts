import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { todayInBuenosAires } from '@monetro/shared';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('gastos fijos: crear desde gastos que ya existen', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  let accountId: string;
  let creditCardId: string;
  const period = todayInBuenosAires().slice(0, 7);

  /** "AAAA-MM" de hace `n` meses. */
  const monthsAgo = (n: number) => {
    const [y, m] = period.split('-').map(Number) as [number, number];
    return new Date(Date.UTC(y, m - 1 - n, 1)).toISOString().slice(0, 7);
  };

  const get = (url: string) => request(app.getHttpServer()).get(url).set(auth);
  const post = (url: string, body: object = {}) =>
    request(app.getHttpServer()).post(url).set(auth).send(body);

  const charge = async (month: string, extra: object = {}) =>
    (
      await post('/api/transactions', {
        type: 'expense',
        amount: '10',
        currency: 'USD',
        description: 'Spotify',
        occurredAt: `${month}-01T12:00:00-03:00`,
        accountId,
        creditCardId,
        ...extra,
      }).expect(201)
    ).body as { id: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: 'rm', email: `rm-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
    accountId = (
      await post('/api/accounts', { name: 'Banco', currency: 'ARS', initialBalance: '0' }).expect(
        201,
      )
    ).body.id;
    creditCardId = (
      await post('/api/credit-cards', {
        accountId,
        name: 'Visa',
        brand: 'visa',
        level: 'gold',
        lastFour: '4242',
      }).expect(201)
    ).body.id;
  });
  afterAll(() => app.close());

  it('propone el repetido, crea el recurrente con tarjeta y deja pagado el mes de origen', async () => {
    await charge(monthsAgo(2));
    const last = await charge(monthsAgo(1));

    const [candidate] = (await get('/api/recurring-expenses/candidates').expect(200)).body;
    expect(candidate).toMatchObject({
      transactionId: last.id,
      name: 'Spotify',
      currency: 'USD',
      creditCardId,
      intervalMonths: 1,
      startPeriod: monthsAgo(1),
    });

    const { transactionId, times: _, ...draft } = candidate;
    const created = (
      await post('/api/recurring-expenses', { ...draft, fromTransactionId: transactionId }).expect(
        201,
      )
    ).body;
    expect(created).toMatchObject({ creditCardId, currency: 'USD' });

    const source = (
      await get(`/api/recurring-expenses/occurrences?period=${monthsAgo(1)}`).expect(200)
    ).body;
    expect(source).toMatchObject([{ status: 'paid', transactionId: last.id }]);
    expect((await get('/api/recurring-expenses/candidates').expect(200)).body).toEqual([]);

    // El cargo del mes llega importado: se sugiere y se vincula, sin crear otro movimiento.
    const arrived = await charge(period);
    const [pending] = (await get(`/api/recurring-expenses/occurrences?period=${period}`)).body;
    const suggested = (await get(`/api/recurring-expenses/occurrences/${pending.id}/suggestions`))
      .body;
    expect(suggested).toMatchObject([{ transactionId: arrived.id }]);
    await post(`/api/recurring-expenses/occurrences/${pending.id}/link`, {
      transactionId: arrived.id,
    }).expect(201);
  });

  it('el buscador de gastos encuentra por descripción o por monto, escrito a la argentina', async () => {
    await charge(period, {
      creditCardId: null,
      currency: 'ARS',
      amount: '185000.50',
      description: 'Gimnasio Central',
    });
    const search = async (q: string) =>
      (await get(`/api/transactions?q=${encodeURIComponent(q)}`).expect(200)).body.items.map(
        (t: { description: string }) => t.description,
      );
    for (const q of ['gimnasio', '185000', '185.000', '$ 185.000,50', '185000.5']) {
      expect(await search(q), q).toEqual(['Gimnasio Central']);
    }
    expect(await search('999')).toEqual([]);
  });

  it('no deja usar como origen un gasto de otra tarjeta o ya usado', async () => {
    const cash = await charge(period, { creditCardId: null, currency: 'ARS', description: 'Luz' });
    const body = { name: 'Luz', amount: '10', accountId, dayOfMonth: 1, startPeriod: period };
    await post('/api/recurring-expenses', {
      ...body,
      creditCardId,
      fromTransactionId: cash.id,
    }).expect(400);
    await post('/api/recurring-expenses', { ...body, fromTransactionId: cash.id }).expect(201);
    await post('/api/recurring-expenses', { ...body, fromTransactionId: cash.id }).expect(400);
  });
});
