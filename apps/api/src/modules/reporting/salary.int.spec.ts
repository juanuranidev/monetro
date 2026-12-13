import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { ExchangeRatesApi } from '../currencies/index.js';
import { InflationApi } from '../inflation/index.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('salario real', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    const res = await http()
      .post('/api/auth/register')
      .send({
        name: 'Salario',
        email: `salario-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });
  afterAll(() => app.close());

  it('pesos, dólares del día de cobro y contra el IPC; el último mes sin IPC queda en null', async () => {
    // Sin red: dólar de 1000 el día de enero y 1100 el de febrero y marzo.
    vi.spyOn(app.get(ExchangeRatesApi), 'sellRates').mockImplementation(async (_casa, dates) => {
      const sell = (d: string) => (d < '2024-02-01' ? '1000' : '1100');
      return new Map(dates.map((d) => [d, { sell: sell(d), date: d }]));
    });
    app.get(InflationApi).setIpc({ '2024-02': '10' });

    const acc = (
      await http()
        .post('/api/accounts')
        .set(auth)
        .send({ name: 'Salario', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body;
    const cats = (await http().get('/api/categories').set(auth)).body as {
      id: string;
      name: string;
    }[];
    const salario = cats.find((c) => c.name === 'Salario')!.id;
    const otros = cats.find((c) => c.name === 'Otros ingresos')!.id;
    const pay = (amount: string, at: string, categoryId: string) =>
      http()
        .post('/api/transactions')
        .set(auth)
        .send({
          type: 'income',
          currency: 'ARS',
          description: 'x',
          accountId: acc.id,
          amount,
          categoryId,
          occurredAt: at,
        })
        .expect(201);

    await pay('1000000', '2024-01-26T12:00:00-03:00', salario);
    // Dos cobros en febrero (salario y bono): se suman al mes.
    await pay('1100000', '2024-02-26T12:00:00-03:00', salario);
    await pay('550000', '2024-02-28T12:00:00-03:00', salario);
    await pay('1210000', '2024-03-26T12:00:00-03:00', salario);
    // Otra categoría: no cuenta.
    await pay('999999', '2024-01-10T12:00:00-03:00', otros);

    const res = (await http().get('/api/reporting/real-salary?year=2024').set(auth).expect(200))
      .body;
    expect(res.categoryId).toBe(salario);
    expect(res.months).toHaveLength(12);
    const m = (k: string) => res.months.find((x: { month: string }) => x.month === k);
    expect(m('2024-01')).toMatchObject({ ars: '1000000.00', usd: '1000.00' });
    expect(m('2024-02')).toMatchObject({
      ars: '1650000.00',
      usd: '1500.00',
      withInflation: '1100000.00',
    });
    // Marzo no tiene IPC publicado: sin comparación contra la inflación.
    expect(m('2024-03')).toMatchObject({ ars: '1210000.00', usd: '1100.00', withInflation: null });
    expect(res.totalArs).toBe('3860000.00');
    expect(res.totalUsd).toBe('3600.00');
    expect(res.lastIpcMonth).toBe('2024-02');
    expect(res.summary).toEqual({
      from: '2024-01',
      to: '2024-02',
      arsPct: '65.0',
      usdPct: '50.0',
      inflationPct: '10.0',
    });

    // Año futuro: sin meses. Año fuera de rango: 400.
    expect(
      (await http().get('/api/reporting/real-salary?year=2100').set(auth)).body.months,
    ).toEqual([]);
    await http().get('/api/reporting/real-salary?year=1800').set(auth).expect(400);
  });
});
