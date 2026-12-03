import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { todayInBuenosAires } from '@monetro/shared';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('gastos fijos: pagos', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  let otherAuth: { Authorization: string };
  const period = todayInBuenosAires().slice(0, 7);
  const today = todayInBuenosAires();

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
    delete: (url: string) => request(app.getHttpServer()).delete(url).set(headers),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('rp-dueno');
    otherAuth = await signUp('rp-otro');
  });
  afterAll(() => app.close());

  const newAccount = async () =>
    (
      await as(auth)
        .post('/api/accounts', { name: 'Cuenta pagos', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body as { id: string };

  /** Gasto fijo vigente desde enero 2026, que vence el día 1 de cada mes. */
  const newExpense = async (accountId: string, extra: object = {}) =>
    (
      await as(auth)
        .post('/api/recurring-expenses', {
          name: 'Expensas',
          amount: '134750',
          accountId,
          dayOfMonth: 1,
          startPeriod: '2026-01',
          ...extra,
        })
        .expect(201)
    ).body as { id: string };

  const occurrenceOf = async (expenseId: string) => {
    const { body } = await as(auth)
      .get(`/api/recurring-expenses/occurrences?period=${period}`)
      .expect(200);
    return body.find((o: { recurringExpenseId: string }) => o.recurringExpenseId === expenseId);
  };

  const newMovement = async (accountId: string, amount: string, description: string) =>
    (
      await as(auth)
        .post('/api/transactions', {
          type: 'expense',
          amount,
          currency: 'ARS',
          description,
          occurredAt: `${today}T12:00:00-03:00`,
          accountId,
          creditCardId: null,
          categoryId: null,
        })
        .expect(201)
    ).body as { id: string };

  it('registrar el pago crea un movimiento de la cuenta y deja la ocurrencia pagada', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id, { name: 'Expensas pago' });
    const occ = await occurrenceOf(expense.id);
    expect(occ.status).not.toBe('paid');

    const { body } = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/payment`)
      .expect(201);
    expect(body).toMatchObject({
      status: 'paid',
      amount: '134750.0000',
      paidAmount: '134750.0000',
    });

    const list = await as(auth).get(`/api/transactions?accountId=${account.id}`).expect(200);
    const movement = list.body.items.find((t: { id: string }) => t.id === body.transactionId);
    expect(movement).toMatchObject({
      type: 'expense',
      description: 'Expensas pago',
      status: 'confirmed',
    });
  });

  it('no paga dos veces el mismo vencimiento', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    await as(auth).post(`/api/recurring-expenses/occurrences/${occ.id}/payment`).expect(201);
    await as(auth).post(`/api/recurring-expenses/occurrences/${occ.id}/payment`).expect(400);
  });

  it('el pago puede tener otro monto, y el previsto no cambia', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    const { body } = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/payment`, { amount: '148750' })
      .expect(201);
    expect(body).toMatchObject({ amount: '134750.0000', paidAmount: '148750.0000' });
  });

  it('vincula un movimiento de la misma cuenta, y quitar el pago solo lo desvincula', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    const movement = await newMovement(account.id, '134750', 'Consorcio');

    const linked = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/link`, { transactionId: movement.id })
      .expect(201);
    expect(linked.body).toMatchObject({
      status: 'paid',
      transactionId: movement.id,
      paymentCreatedTransaction: false,
    });

    const unlinked = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/unlink`)
      .expect(201);
    expect(unlinked.body).toMatchObject({ transactionId: null });
    expect(unlinked.body.status).not.toBe('paid');

    const list = await as(auth).get(`/api/transactions?accountId=${account.id}`).expect(200);
    expect(list.body.items.map((t: { id: string }) => t.id)).toContain(movement.id);
  });

  it('quitar un pago registrado desde el vencimiento borra el movimiento que creó', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    const { body } = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/payment`)
      .expect(201);
    expect(body.transactionId).toBeTruthy();
    expect(body.paymentCreatedTransaction).toBe(true);

    await as(auth).post(`/api/recurring-expenses/occurrences/${occ.id}/unlink`).expect(201);

    const list = await as(auth).get(`/api/transactions?accountId=${account.id}`).expect(200);
    expect(list.body.items.map((t: { id: string }) => t.id)).not.toContain(body.transactionId);
    // y el vencimiento se puede pagar de nuevo
    await as(auth).post(`/api/recurring-expenses/occurrences/${occ.id}/payment`).expect(201);
  });

  it('un movimiento ya usado para un pago no se vincula a otro vencimiento', async () => {
    const account = await newAccount();
    const first = await newExpense(account.id, { name: 'Primero' });
    const second = await newExpense(account.id, { name: 'Segundo' });
    const movement = await newMovement(account.id, '100', 'Algo');
    const occFirst = await occurrenceOf(first.id);
    const occSecond = await occurrenceOf(second.id);
    await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occFirst.id}/link`, {
        transactionId: movement.id,
      })
      .expect(201);
    await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occSecond.id}/link`, {
        transactionId: movement.id,
      })
      .expect(400);
  });

  it('no vincula un movimiento de otra cuenta', async () => {
    const account = await newAccount();
    const other = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    const movement = await newMovement(other.id, '134750', 'Otra cuenta');
    await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/link`, { transactionId: movement.id })
      .expect(400);
  });

  it('si se borra el movimiento que pagó, el vencimiento vuelve a pendiente', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    const { body } = await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/payment`)
      .expect(201);
    await as(auth).delete(`/api/transactions/${body.transactionId}`).expect(204);
    const again = await occurrenceOf(expense.id);
    expect(again.transactionId).toBeNull();
    expect(again.status).not.toBe('paid');
  });

  it('sugiere movimientos del mes por monto parecido o por el texto guardado', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id, { name: 'Expensas sug', matchHint: 'consorcio' });
    const occ = await occurrenceOf(expense.id);
    const byText = await newMovement(account.id, '9000', 'Pago CONSORCIO noviembre');
    const byAmount = await newMovement(account.id, '140000', 'Transferencia varios');
    const far = await newMovement(account.id, '999999', 'Lejano');

    const { body } = await as(auth)
      .get(`/api/recurring-expenses/occurrences/${occ.id}/suggestions`)
      .expect(200);
    const ids = body.map((s: { transactionId: string }) => s.transactionId);
    expect(ids).toEqual(expect.arrayContaining([byText.id, byAmount.id]));
    expect(ids).not.toContain(far.id);
    expect(
      body.find((s: { transactionId: string }) => s.transactionId === byText.id).matchedBy,
    ).toBe('text');
  });

  it('no sugiere movimientos ya vinculados y no deja ver vencimientos ajenos', async () => {
    const account = await newAccount();
    const expense = await newExpense(account.id);
    const occ = await occurrenceOf(expense.id);
    const movement = await newMovement(account.id, '134750', 'Ya usado');
    await as(auth)
      .post(`/api/recurring-expenses/occurrences/${occ.id}/link`, { transactionId: movement.id })
      .expect(201);
    const expense2 = await newExpense(account.id, { name: 'Otro fijo' });
    const occ2 = await occurrenceOf(expense2.id);
    const { body } = await as(auth)
      .get(`/api/recurring-expenses/occurrences/${occ2.id}/suggestions`)
      .expect(200);
    expect(body.map((s: { transactionId: string }) => s.transactionId)).not.toContain(movement.id);
    await as(otherAuth)
      .get(`/api/recurring-expenses/occurrences/${occ2.id}/suggestions`)
      .expect(404);
  });
});
