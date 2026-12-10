import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { DEFAULT_DASHBOARD_LAYOUT } from '@monetro/shared';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { CurrenciesApi } from '../currencies/index.js';
import { InflationApi } from '../inflation/index.js';
import { periods, shiftMonths } from './dashboard.queries.js';

describe('períodos', () => {
  it('compara el mismo tramo del mes anterior', () => {
    expect(periods('2026-11-01', '2026-11-30', '2026-11-15')).toEqual({
      until: '2026-11-15',
      prevFrom: '2026-10-01',
      prevUntil: '2026-10-15',
    });
    expect(shiftMonths('2026-03-31', -1)).toBe('2026-02-28');
  });
  it('un período de tres meses se compara con los tres anteriores', () => {
    expect(periods('2026-08-01', '2026-10-31', '2026-11-29')).toEqual({
      until: '2026-10-31',
      prevFrom: '2026-05-01',
      prevUntil: '2026-07-31',
    });
  });
});

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('dashboard', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    app.get(CurrenciesApi).setDollarRate({
      buy: '900',
      sell: '1000',
      publishedAt: '2026-11-27T21:55:00.000Z',
    });
    const res = await http()
      .post('/api/auth/register')
      .send({
        name: 'Dash',
        email: `dash-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });
  afterAll(() => app.close());

  it('guarda la disposición por usuario y valida las cards', async () => {
    const initial = await http().get('/api/users/me/dashboard').set(auth).expect(200);
    expect(initial.body).toEqual(DEFAULT_DASHBOARD_LAYOUT);

    const layout = [{ cardKey: 'summary', x: 0, y: 0, w: 12, h: 8 }];
    await http().put('/api/users/me/dashboard').set(auth).send(layout).expect(200);
    expect((await http().get('/api/users/me/dashboard').set(auth)).body).toEqual(layout);

    await http()
      .put('/api/users/me/dashboard')
      .set(auth)
      .send([{ cardKey: 'nope', x: 0, y: 0, w: 1, h: 1 }])
      .expect(400);
    await http().put('/api/users/me/dashboard').set(auth).send([layout[0], layout[0]]).expect(400);
    await http().get('/api/users/me/dashboard').expect(401);
  });

  it('agrega y convierte a la moneda elegida', async () => {
    const mk = async (body: object) =>
      (await http().post('/api/accounts').set(auth).send(body).expect(201)).body;
    const ars = await mk({ name: 'Pesos', currency: 'ARS', initialBalance: '10000' });
    const usd = await mk({ name: 'Dólares', currency: 'USD', initialBalance: '5' });
    const hidden = await mk({ name: 'Oculta', currency: 'ARS', excludeFromStats: true });
    const card = (
      await http()
        .post('/api/credit-cards')
        .set(auth)
        .send({ accountId: ars.id, name: 'Visa', brand: 'visa', level: 'gold', limit: '100000' })
        .expect(201)
    ).body;
    const cats = (await http().get('/api/categories').set(auth)).body as {
      id: string;
      name: string;
    }[];
    const super_ = cats.find((c) => c.name === 'Supermercado')!.id;

    const tx = (accountId: string, o: object) =>
      http()
        .post('/api/transactions')
        .set(auth)
        .send({ currency: 'ARS', description: 'x', accountId, ...o })
        .expect(201);
    // Noviembre
    await tx(ars.id, { type: 'income', amount: '50000', occurredAt: '2026-11-02T12:00:00-03:00' });
    await tx(ars.id, {
      type: 'expense',
      amount: '12000',
      categoryId: super_,
      occurredAt: '2026-11-03T12:00:00-03:00',
    });
    await tx(usd.id, {
      type: 'expense',
      amount: '2',
      currency: 'USD',
      occurredAt: '2026-11-03T12:00:00-03:00',
    });
    await tx(ars.id, {
      type: 'expense',
      amount: '3000',
      creditCardId: card.id,
      occurredAt: '2026-11-04T12:00:00-03:00',
    });
    await tx(hidden.id, {
      type: 'expense',
      amount: '999',
      occurredAt: '2026-11-04T12:00:00-03:00',
    });
    // Octubre (período anterior)
    await tx(ars.id, { type: 'expense', amount: '4000', occurredAt: '2026-10-03T12:00:00-03:00' });

    const get = (q: string) => http().get(`/api/reporting/dashboard?${q}`).set(auth).expect(200);
    const nov = (await get('currency=ARS&from=2026-11-01&to=2026-11-30')).body;
    // gastos: 12000 + 2 USD × 1000 = 14000. El consumo de 3000 con tarjeta no cuenta hasta que se pague
    // el resumen; la cuenta oculta tampoco.
    expect(nov.totals).toMatchObject({
      income: '50000.00',
      expense: '14000.00',
      count: 3,
      prevExpense: '4000.00',
    });
    expect(nov.converted).toBe(true);
    expect(nov.days).toHaveLength(Number(nov.until.slice(8)) || 30);
    expect(nov.categories).toEqual(
      expect.arrayContaining([
        { categoryId: super_, type: 'expense', amount: '12000.00', count: 1 },
      ]),
    );
    // Saldo de cuentas (sin tarjeta, sin la oculta): 10000 + 5 USD × 1000 + 50000 − 12000 − 2000 − 4000 (octubre) = 47000.
    expect(nov.balances.at(-1).balance).toBe('47000.00');
    expect(nov.cards).toEqual([{ creditCardId: card.id, spent: '3000.00', limit: '100000.00' }]);

    const inUsd = (await get('currency=USD&from=2026-11-01&to=2026-11-30')).body;
    expect(inUsd.totals).toMatchObject({ income: '50.00', expense: '14.00' });
    expect(inUsd.cards[0].limit).toBe('100.00');
  });

  it('una cuenta excluida o borrada no aparece en cards ni estadísticas', async () => {
    const mk = async (body: object) =>
      (await http().post('/api/accounts').set(auth).send(body).expect(201)).body;
    const card = (accountId: string, name: string) =>
      http()
        .post('/api/credit-cards')
        .set(auth)
        .send({ accountId, name, brand: 'visa', level: 'gold', limit: '100000' })
        .expect(201)
        .then((r) => r.body);
    const tx = (accountId: string, o: object) =>
      http()
        .post('/api/transactions')
        .set(auth)
        .send({ currency: 'ARS', description: 'x', accountId, ...o })
        .expect(201);

    const normal = await mk({ name: 'Normal sep', currency: 'ARS' });
    const excluded = await mk({ name: 'Excluida sep', currency: 'ARS', excludeFromStats: true });
    const borrada = await mk({ name: 'Borrada sep', currency: 'ARS' });
    const cardNormal = await card(normal.id, 'Visa normal');
    const cardExcluded = await card(excluded.id, 'Visa excluida');

    // Septiembre (período aislado de los otros tests).
    await tx(normal.id, {
      type: 'expense',
      amount: '3000',
      creditCardId: cardNormal.id,
      occurredAt: '2026-09-04T12:00:00-03:00',
    });
    await tx(excluded.id, {
      type: 'expense',
      amount: '500',
      creditCardId: cardExcluded.id,
      occurredAt: '2026-09-04T12:00:00-03:00',
    });
    await tx(borrada.id, {
      type: 'expense',
      amount: '700',
      occurredAt: '2026-09-05T12:00:00-03:00',
    });

    const sep = () =>
      http()
        .get('/api/reporting/dashboard?currency=ARS&from=2026-09-01&to=2026-09-30')
        .set(auth)
        .expect(200)
        .then((r) => r.body);

    const antes = await sep();
    expect(antes.totals).toMatchObject({ expense: '700.00' });
    expect(antes.cards).toEqual(
      expect.arrayContaining([
        { creditCardId: cardNormal.id, spent: '3000.00', limit: '100000.00' },
      ]),
    );
    expect(antes.cards.map((c: { creditCardId: string }) => c.creditCardId)).not.toContain(
      cardExcluded.id,
    );

    await http().delete(`/api/accounts/${borrada.id}`).set(auth).expect(204);
    const despues = await sep();
    expect(despues.totals).toMatchObject({ expense: '0.00' });
  });

  it('sin cotización cuenta solo la moneda pedida', async () => {
    app.get(CurrenciesApi).setDollarRate(null);
    const res = await http()
      .get('/api/reporting/dashboard?currency=ARS&from=2026-11-01&to=2026-11-30')
      .set(auth)
      .expect(200);
    expect(res.body.converted).toBe(false);
    expect(res.body.totals.expense).toBe('12000.00');
    await http()
      .get('/api/reporting/dashboard?currency=ARS&from=2026-12-01&to=2026-11-01')
      .set(auth)
      .expect(400);
  });

  it('año calendario: meses, saldo al cierre y categoría', async () => {
    const mk = async (body: object) =>
      (await http().post('/api/accounts').set(auth).send(body).expect(201)).body;
    const ano = await mk({ name: 'Año 2024', currency: 'ARS', initialBalance: '1000' });
    const oculta = await mk({ name: 'Año oculta', currency: 'ARS', excludeFromStats: true });
    const card = (
      await http()
        .post('/api/credit-cards')
        .set(auth)
        .send({
          accountId: ano.id,
          name: 'Visa 2024',
          brand: 'visa',
          level: 'gold',
          limit: '100000',
        })
        .expect(201)
    ).body;
    const super_ = (
      (await http().get('/api/categories').set(auth)).body as { id: string; name: string }[]
    ).find((c) => c.name === 'Supermercado')!.id;
    const tx = (accountId: string, o: object) =>
      http()
        .post('/api/transactions')
        .set(auth)
        .send({ currency: 'ARS', description: 'x', accountId, ...o })
        .expect(201);

    await tx(ano.id, { type: 'income', amount: '500', occurredAt: '2024-03-10T12:00:00-03:00' });
    await tx(ano.id, {
      type: 'expense',
      amount: '200',
      categoryId: super_,
      occurredAt: '2024-03-12T12:00:00-03:00',
    });
    await tx(ano.id, {
      type: 'expense',
      amount: '100',
      categoryId: super_,
      occurredAt: '2024-05-01T12:00:00-03:00',
    });
    // Con tarjeta y cuenta excluida: no entran en ningún mes ni en el saldo.
    await tx(ano.id, {
      type: 'expense',
      amount: '3000',
      creditCardId: card.id,
      occurredAt: '2024-05-02T12:00:00-03:00',
    });
    await tx(oculta.id, {
      type: 'income',
      amount: '9999',
      occurredAt: '2024-03-10T12:00:00-03:00',
    });

    const get = (q: string) => http().get(`/api/reporting/yearly?${q}`).set(auth).expect(200);
    const res = (await get(`currency=ARS&year=2024&categoryId=${super_}`)).body;
    expect(res.months).toHaveLength(12);
    expect(res.firstYear).toBe(2024);
    expect(res.categoryId).toBe(super_);
    const mes = (m: string) => res.months.find((x: { month: string }) => x.month === m);
    expect(mes('2024-01')).toMatchObject({ income: '0.00', expense: '0.00' });
    expect(mes('2024-03')).toMatchObject({
      income: '500.00',
      expense: '200.00',
      categoryExpense: '200.00',
    });
    expect(mes('2024-05')).toMatchObject({
      income: '0.00',
      expense: '100.00',
      categoryExpense: '100.00',
    });
    // El saldo de todas las cuentas del usuario no es cero en enero: comparo diferencias entre meses.
    const bal = (m: string) => Number(mes(m).balance);
    expect(bal('2024-03') - bal('2024-01')).toBe(300);
    expect(bal('2024-05') - bal('2024-03')).toBe(-100);
    expect(mes('2024-12').balance).toBe(mes('2024-05').balance);

    // Sin categoría pedida: usa la primera creada del usuario.
    const def = (await get('currency=ARS&year=2024')).body;
    expect(typeof def.categoryId).toBe('string');

    // Año futuro: sin meses. Año fuera de rango: 400.
    expect((await get('currency=ARS&year=2100')).body.months).toEqual([]);
    await http().get('/api/reporting/yearly?currency=ARS&year=1800').set(auth).expect(400);

    // Contra la inflación: base en marzo ($200), IPC de abril y mayo 10 % cada uno; junio sin IPC.
    app.get(InflationApi).setIpc({ '2024-04': '10', '2024-05': '10' });
    const inf = (
      await http()
        .get(`/api/reporting/category-inflation?currency=ARS&year=2024&categoryId=${super_}`)
        .set(auth)
        .expect(200)
    ).body;
    const pt = (m: string) => inf.months.find((x: { month: string }) => x.month === m);
    expect(pt('2024-01')).toMatchObject({ paid: null, withInflation: null });
    expect(pt('2024-03')).toMatchObject({ paid: '200.00', withInflation: '200.00' });
    expect(pt('2024-04')).toMatchObject({ paid: null, withInflation: '220.00' });
    expect(pt('2024-05')).toMatchObject({ paid: '100.00', withInflation: '242.00' });
    expect(pt('2024-06').withInflation).toBeNull();
    expect(inf.lastIpcMonth).toBe('2024-05');
    expect(inf.summary).toEqual({
      from: '2024-03',
      to: '2024-05',
      paidPct: '-50.0',
      inflationPct: '21.0',
    });
    await http()
      .get('/api/reporting/category-inflation?currency=ARS&year=1800')
      .set(auth)
      .expect(400);
  });

  it('gastos con tarjeta por mes y por categoría: consumos menos anulaciones, sin pagos ni fuera de rango', async () => {
    const reg = await http()
      .post('/api/auth/register')
      .send({
        name: 'Tarjetas',
        email: `tarjetas-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    const me = { Authorization: `Bearer ${reg.body.accessToken}` };
    const acc = (
      await http()
        .post('/api/accounts')
        .set(me)
        .send({ name: 'Cuenta', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body;
    const card = (
      await http()
        .post('/api/credit-cards')
        .set(me)
        .send({ accountId: acc.id, name: 'Visa', brand: 'visa', level: 'gold', limit: '100000' })
        .expect(201)
    ).body;
    const cats = (await http().get('/api/categories').set(me)).body as {
      id: string;
      name: string;
    }[];
    const super_ = cats.find((c) => c.name === 'Supermercado')!.id;

    const tx = (o: object) =>
      http()
        .post('/api/transactions')
        .set(me)
        .send({ currency: 'ARS', description: 'x', accountId: acc.id, ...o })
        .expect(201);
    await tx({
      type: 'expense',
      amount: '1000',
      categoryId: super_,
      creditCardId: card.id,
      occurredAt: '2026-03-05T12:00:00-03:00',
    });
    await tx({
      type: 'expense',
      amount: '500',
      creditCardId: card.id,
      occurredAt: '2026-03-20T12:00:00-03:00',
    });
    // Anulación: resta.
    await tx({
      type: 'income',
      amount: '200',
      categoryId: super_,
      creditCardId: card.id,
      occurredAt: '2026-03-21T12:00:00-03:00',
    });
    await tx({
      type: 'expense',
      amount: '700',
      categoryId: super_,
      creditCardId: card.id,
      occurredAt: '2026-05-02T12:00:00-03:00',
    });
    // Fuera del rango, y un gasto sin tarjeta: no cuentan.
    await tx({
      type: 'expense',
      amount: '999',
      categoryId: super_,
      creditCardId: card.id,
      occurredAt: '2026-06-01T12:00:00-03:00',
    });
    await tx({ type: 'expense', amount: '50', occurredAt: '2026-03-10T12:00:00-03:00' });

    // Otros tests cambian la cotización: la fijo acá para medir la conversión.
    app.get(CurrenciesApi).setDollarRate({
      buy: '900',
      sell: '1000',
      publishedAt: '2026-11-27T21:55:00.000Z',
    });
    const res = (
      await http()
        .get('/api/reporting/card-spending?currency=ARS&from=2026-03&to=2026-05')
        .set(me)
        .expect(200)
    ).body;
    // Abril sale en cero: un renglón por mes del rango.
    expect(res.months).toEqual([
      { month: '2026-03', spent: '1300.00' },
      { month: '2026-04', spent: '0.00' },
      { month: '2026-05', spent: '700.00' },
    ]);
    expect(res.categories).toEqual([
      { categoryId: super_, amount: '1500.00', count: 3 },
      { categoryId: null, amount: '500.00', count: 1 },
    ]);
    expect(res.converted).toBe(true);

    // Rango al revés, o de más de 120 meses: 400.
    await http()
      .get('/api/reporting/card-spending?currency=ARS&from=2026-05&to=2026-03')
      .set(me)
      .expect(400);
    await http()
      .get('/api/reporting/card-spending?currency=ARS&from=2000-01&to=2026-03')
      .set(me)
      .expect(400);
  });

  it('capital mes a mes: cuentas no excluidas más plazos fijos valuados a cada cierre', async () => {
    const tag = `cap-${Date.now()}`;
    const res = await http()
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    const me = { Authorization: `Bearer ${res.body.accessToken}` };
    const mk = async (body: object) =>
      (await http().post('/api/accounts').set(me).send(body).expect(201)).body as { id: string };

    const ars = await mk({ name: 'Cuenta', currency: 'ARS', initialBalance: '100000' });
    const excluded = await mk({
      name: 'Excluida',
      currency: 'ARS',
      initialBalance: '50000',
      excludeFromStats: true,
    });
    // 30000 al 36% TNA, 1/3 al 30/5 (90 días). Sale de la cuenta el 1/3.
    await http()
      .post('/api/fixed-deposits')
      .set(me)
      .send({
        accountId: ars.id,
        principal: '30000',
        tna: '36',
        startDate: '2026-03-01',
        maturityDate: '2026-05-30',
      })
      .expect(201);
    // Plazo fijo de una cuenta excluida: no cuenta.
    await http()
      .post('/api/fixed-deposits')
      .set(me)
      .send({
        accountId: excluded.id,
        principal: '10000',
        tna: '36',
        startDate: '2026-03-01',
        maturityDate: '2026-05-30',
      })
      .expect(201);
    const body = (
      await http()
        .get('/api/reporting/dashboard?currency=ARS&from=2026-02-01&to=2026-06-30')
        .set(me)
        .expect(200)
    ).body;
    // Capital mes a mes: siempre los 12 meses del año, aunque el período pida solo febrero a junio.
    expect(body.capital).toHaveLength(12);
    expect(body.capital[0]).toEqual({
      month: '2026-01',
      available: '100000.00',
      fixedDeposits: '0.00',
      total: '100000.00',
    });
    const capital = (month: string) =>
      body.capital.find((c: { month: string }) => c.month === month);
    expect(capital('2026-02')).toEqual({
      month: '2026-02',
      available: '100000.00',
      fixedDeposits: '0.00',
      total: '100000.00',
    });
    // Marzo: 70000 disponibles + 30000 de capital + 887.6712 de interés a 30 días (valor 30887.67).
    expect(capital('2026-03')).toEqual({
      month: '2026-03',
      available: '70000.00',
      fixedDeposits: '30887.67',
      total: '100887.67',
    });
    // Abril: 60 días de interés, 1775.3425.
    expect(capital('2026-04')).toEqual({
      month: '2026-04',
      available: '70000.00',
      fixedDeposits: '31775.34',
      total: '101775.34',
    });
    // Mayo y junio: venció el 30/5 y sigue sin cobrar. Vale capital + interés total (interés con tope).
    expect(capital('2026-05')).toEqual({
      month: '2026-05',
      available: '70000.00',
      fixedDeposits: '32663.01',
      total: '102663.01',
    });
    expect(capital('2026-06')).toEqual({
      month: '2026-06',
      available: '70000.00',
      fixedDeposits: '32663.01',
      total: '102663.01',
    });
    // Balance histórico: el saldo diario también suma cada plazo una sola vez (no el de la cuenta excluida).
    const daily = (date: string) =>
      body.balances.find((b: { date: string }) => b.date === date).balance;
    expect(daily('2026-02-15')).toBe('100000.00');
    // El 1/3 sale 30000 de la cuenta y entra el mismo capital como plazo: el total no cambia.
    expect(daily('2026-03-01')).toBe('100000.00');
    expect(daily('2026-05-31')).toBe('102663.01');

    // Evolución del capital: incluye los plazos fijos, y con accountId mide solo esa cuenta.
    const yearly = (
      await http()
        .get(`/api/reporting/yearly?currency=ARS&year=2026&convert=false&accountId=${ars.id}`)
        .set(me)
        .expect(200)
    ).body;
    const balanceOf = (month: string) =>
      yearly.months.find((m: { month: string }) => m.month === month).balance;
    expect(balanceOf('2026-02')).toBe('100000.00');
    expect(balanceOf('2026-03')).toBe('100887.67');
    expect(balanceOf('2026-06')).toBe('102663.01');
  });
});
