import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { todayInBuenosAires } from '@monetro/shared';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
const shift = (period: string, n: number) => {
  const [y, m] = period.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};

describe('gastos recurrentes: cambios a futuro', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  const current = todayInBuenosAires().slice(0, 7);
  const previous = shift(current, -1);
  const next = shift(current, 1);

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };
  const as = (headers: { Authorization: string }) => ({
    get: (url: string) => request(app.getHttpServer()).get(url).set(headers),
    post: (url: string, body: object = {}) =>
      request(app.getHttpServer()).post(url).set(headers).send(body),
    patch: (url: string, body: object) =>
      request(app.getHttpServer()).patch(url).set(headers).send(body),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('ru-dueno');
  });
  afterAll(() => app.close());

  const newAccount = async () =>
    (
      await as(auth)
        .post('/api/accounts', { name: 'Cuenta cambios', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body as { id: string };

  const occurrence = async (expenseId: string, period: string) => {
    const { body } = await as(auth)
      .get(`/api/recurring-expenses/occurrences?period=${period}`)
      .expect(200);
    return body.find((o: { recurringExpenseId: string }) => o.recurringExpenseId === expenseId);
  };

  it('sin applyToFuture, los vencimientos ya creados quedan con el monto anterior', async () => {
    const account = await newAccount();
    const { body: expense } = await as(auth)
      .post('/api/recurring-expenses', {
        name: 'Gimnasio cambios',
        amount: '10000',
        accountId: account.id,
        dayOfMonth: 5,
        startPeriod: '2026-01',
      })
      .expect(201);
    await occurrence(expense.id, current);
    await occurrence(expense.id, next);

    await as(auth)
      .patch(`/api/recurring-expenses/${expense.id}`, { amount: '20000' })
      .expect(200);

    expect((await occurrence(expense.id, current)).amount).toBe('10000.0000');
    expect((await occurrence(expense.id, next)).amount).toBe('10000.0000');
  });

  it('pendingFutureCount cuenta los vencimientos del mes actual en adelante sin pagar', async () => {
    const account = await newAccount();
    const { body: expense } = await as(auth)
      .post('/api/recurring-expenses', {
        name: 'Conteo futuros',
        amount: '5000',
        accountId: account.id,
        dayOfMonth: 3,
        startPeriod: '2026-01',
      })
      .expect(201);
    await occurrence(expense.id, previous);
    await occurrence(expense.id, current);
    await occurrence(expense.id, next);
    const { body } = await as(auth)
      .get(`/api/recurring-expenses/${expense.id}/future-count`)
      .expect(200);
    expect(body.count).toBe(2);
  });

  it('con applyToFuture, actualiza los pendientes desde el mes actual; pasados y pagados no cambian', async () => {
    const account = await newAccount();
    const { body: expense } = await as(auth)
      .post('/api/recurring-expenses', {
        name: 'Expensas cambios',
        amount: '100000',
        accountId: account.id,
        dayOfMonth: 2,
        startPeriod: '2026-01',
      })
      .expect(201);
    const past = await occurrence(expense.id, previous);
    const now = await occurrence(expense.id, current);
    const future = await occurrence(expense.id, next);
    const paid = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${future.id}/payment`, { amount: '100000' })
      .expect(201);
    expect(paid.body.status).toBe('paid');

    await as(auth)
      .patch(`/api/recurring-expenses/${expense.id}`, {
        amount: '150000',
        dayOfMonth: 9,
        applyToFuture: true,
      })
      .expect(200);

    const pastAfter = await occurrence(expense.id, previous);
    expect(pastAfter.amount).toBe(past.amount);
    expect(pastAfter.dueDate).toBe(past.dueDate);

    const nowAfter = await occurrence(expense.id, current);
    expect(nowAfter.amount).toBe('150000.0000');
    expect(nowAfter.dueDate).toBe(`${current}-09`);

    // El pagado sigue con lo que realmente pagó, no con el nuevo previsto.
    const futureAfter = await occurrence(expense.id, next);
    expect(futureAfter.status).toBe('paid');
    expect(futureAfter.amount).toBe(future.amount);
    expect(now.id).toBe(nowAfter.id);
  });
});
