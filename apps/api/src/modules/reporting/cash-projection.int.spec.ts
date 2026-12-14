import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { todayInBuenosAires } from '@monetro/shared';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { AccountsApi } from '../accounts/index.js';
import { addDays, statementOf } from './cash-projection.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('proyección de caja', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  let userId: string;
  const http = () => request(app.getHttpServer());
  const post = (url: string, body: object) => http().post(url).set(auth).send(body);
  const today = todayInBuenosAires();

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    const res = await http()
      .post('/api/auth/register')
      .send({
        name: 'Caja',
        email: `caja-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
    userId = JSON.parse(
      Buffer.from(res.body.accessToken.split('.')[1], 'base64url').toString(),
    ).sub;
  });
  afterAll(() => app.close());

  const newAccount = async (initialBalance: string) =>
    (
      await post('/api/accounts', {
        name: `Caja ${initialBalance}`,
        currency: 'ARS',
        initialBalance,
      }).expect(201)
    ).body as { id: string };

  it('sin cuentas, la proyección arranca en cero y sin eventos', async () => {
    const { body } = await http()
      .get('/api/reporting/cash-projection?currency=ARS&months=1')
      .set(auth)
      .expect(200);
    expect(body.startBalance).toBe('0.00');
    expect(body.months).toHaveLength(1);
    expect(body.events).toEqual([]);
  });

  it('suma recurrente y resumen de tarjeta al saldo de hoy; las excluidas no cuentan', async () => {
    const account = await newAccount('1000000');
    const excluded = await newAccount('5000000');
    await http()
      .patch(`/api/accounts/${excluded.id}`)
      .set(auth)
      .send({ excludeFromStats: true })
      .expect(200);

    await post('/api/transactions', {
      type: 'expense',
      amount: '100000',
      currency: 'ARS',
      description: 'Compra',
      occurredAt: `${today}T12:00:00-03:00`,
      accountId: account.id,
    }).expect(201);

    const rent = (
      await post('/api/recurring-expenses', {
        name: 'Alquiler',
        amount: '200000',
        accountId: account.id,
        dayOfMonth: 28,
        intervalMonths: 12,
        startPeriod: today.slice(0, 7),
      }).expect(201)
    ).body as { id: string };

    const card = (
      await post('/api/credit-cards', {
        accountId: account.id,
        name: 'Visa',
        brand: 'visa',
        level: 'classic',
      }).expect(201)
    ).body as { id: string };
    await app.get(AccountsApi).setStatementDays(userId, card.id, { closingDay: 28, dueDay: 5 });
    await post('/api/transactions', {
      type: 'expense',
      amount: '50000',
      currency: 'ARS',
      description: 'Consumo tarjeta',
      occurredAt: `${today}T12:00:00-03:00`,
      accountId: account.id,
      creditCardId: card.id,
    }).expect(201);

    const { body } = await http()
      .get('/api/reporting/cash-projection?currency=ARS&months=3')
      .set(auth)
      .expect(200);

    // 1.000.000 − 100.000 de la compra. La tarjeta no mueve el saldo.
    expect(body.startBalance).toBe('900000.00');
    const byKind = (kind: string) => body.events.filter((e: { kind: string }) => e.kind === kind);
    expect(byKind('recurring')).toHaveLength(1);
    expect(byKind('recurring')[0].amount).toBe('-200000.00');
    expect(byKind('card')).toEqual([
      {
        date: statementOf(today, 28, 5).due,
        kind: 'card',
        label: 'Resumen Visa',
        amount: '-50000.00',
      },
    ]);
    expect(body.in60.balance).toBe('650000.00');

    // Sin el alquiler tildado, no se descuenta.
    const skipped = await http()
      .get(`/api/reporting/cash-projection?currency=ARS&months=3&skipRecurring=${rent.id}`)
      .set(auth)
      .expect(200);
    expect(skipped.body.events.some((e: { kind: string }) => e.kind === 'recurring')).toBe(false);
    expect(skipped.body.in60.balance).toBe('850000.00');
    expect(body.skipped).toEqual({ cardsWithoutDates: 0, noRate: 0 });
  });

  it('suma el promedio de sueldos, extras y otros gastos, ', async () => {
    const before = (
      await http().get('/api/reporting/cash-projection?currency=ARS&months=1').set(auth).expect(200)
    ).body.startBalance as string;
    const account = await newAccount('100000');
    const cats = (await http().get('/api/categories').set(auth)).body as {
      id: string;
      name: string;
    }[];
    const salario = cats.find((c) => c.name === 'Salario')!.id;
    for (const [amount, day] of [
      ['1000000', '01'],
      ['2000000', '02'],
    ] as const)
      await post('/api/transactions', {
        type: 'income',
        amount,
        currency: 'ARS',
        description: 'Sueldo',
        occurredAt: `${today.slice(0, 4)}-01-${day}T12:00:00-03:00`,
        accountId: account.id,
        categoryId: salario,
      }).expect(201);
    const startBalance = Number(before) + 100000 + 3000000;

    const extras = encodeURIComponent(
      JSON.stringify([{ month: addDays(today, 40).slice(0, 7), amount: '500000', label: 'Bono' }]),
    );
    const { body } = await http()
      .get(
        `/api/reporting/cash-projection?currency=ARS&months=3&otherExpenses=100000&extras=${extras}`,
      )
      .set(auth)
      .expect(200);
    expect(body.startBalance).toBe(startBalance.toFixed(2));
    expect(body.salary).toMatchObject({ used: '1500000.00', average: '1500000.00', count: 2 });
    expect(body.months).toHaveLength(3);
    expect(body.months.at(-1).salary).toBe('1500000.00');
    expect(body.months.at(-1).other).toBe('100000.00');
    expect(body.events.filter((e: { kind: string }) => e.kind === 'extra')).toHaveLength(1);

    // Un sueldo escrito pisa el promedio.
    const manual = await http()
      .get('/api/reporting/cash-projection?currency=ARS&months=2&salary=900000')
      .set(auth)
      .expect(200);
    expect(manual.body.salary).toMatchObject({ used: '900000.00', average: '1500000.00' });
  });

  it('un extra mal formado se rechaza', async () => {
    await http()
      .get('/api/reporting/cash-projection?currency=ARS&extras=nada')
      .set(auth)
      .expect(400);
  });

  it('un pago registrado saca el vencimiento de la proyección', async () => {
    const account = await newAccount('0');
    const expense = (
      await post('/api/recurring-expenses', {
        name: 'Gimnasio',
        amount: '30000',
        accountId: account.id,
        dayOfMonth: 28,
        intervalMonths: 12,
        startPeriod: today.slice(0, 7),
      }).expect(201)
    ).body as { id: string };
    const get = async () =>
      (await http().get('/api/reporting/cash-projection?currency=ARS').set(auth).expect(200)).body
        .events as { label: string }[];
    expect((await get()).some((e) => e.label === 'Gimnasio')).toBe(true);

    const [occurrence] = (
      await http()
        .get(`/api/recurring-expenses/occurrences?period=${today.slice(0, 7)}`)
        .set(auth)
        .expect(200)
    ).body.filter((o: { recurringExpenseId?: string; name: string }) => o.name === 'Gimnasio');
    await post(`/api/recurring-expenses/occurrences/${occurrence.id}/payment`, {}).expect(201);
    expect((await get()).some((e) => e.label === 'Gimnasio')).toBe(false);
    expect(expense.id).toBeTruthy();
  });
});
