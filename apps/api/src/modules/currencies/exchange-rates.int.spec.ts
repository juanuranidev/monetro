import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { and, gte, lt } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { DB, type Db } from '../../database/database.module.js';
import { exchangeRates } from './infrastructure/exchange-rates.schema.js';

// Fechas de 1990: no chocan con datos reales ni con otros tests. Se borran al final.
const YEAR = '1990';

function clearTestRows(db: Db) {
  return db
    .delete(exchangeRates)
    .where(and(gte(exchangeRates.date, `${YEAR}-01-01`), lt(exchangeRates.date, '1991-01-01')));
}

function apiRow(fecha: string, compra: number, venta: number) {
  return new Response(JSON.stringify({ casa: 'blue', compra, venta, fecha }), { status: 200 });
}

describe('histórico del dólar', () => {
  let app: INestApplication;
  let db: Db;
  let auth: { Authorization: string };
  let fetchSpy: ReturnType<typeof vi.spyOn>;
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DB);
    // Por si una corrida anterior se cortó antes de limpiar.
    await clearTestRows(db);
    const res = await http()
      .post('/api/auth/register')
      .send({
        name: 'Dolar',
        email: `dolar-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  afterAll(async () => {
    await clearTestRows(db);
    await app.close();
  });

  it('trae de la API la primera vez y después sale de la caché', async () => {
    fetchSpy.mockResolvedValue(apiRow(`${YEAR}-03-10`, 100, 105.5));

    const first = await http()
      .get(`/api/currencies/exchange-rates/blue/${YEAR}-03-10`)
      .set(auth)
      .expect(200);
    expect(first.body).toEqual({
      requestedDate: `${YEAR}-03-10`,
      rate: { casa: 'blue', date: `${YEAR}-03-10`, buy: '100.0000', sell: '105.5000' },
      stale: false,
    });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(String(fetchSpy.mock.calls[0]?.[0])).toBe(
      `https://api.argentinadatos.com/v1/cotizaciones/dolares/blue/${YEAR}/03/10`,
    );

    await http().get(`/api/currencies/exchange-rates/blue/${YEAR}-03-10`).set(auth).expect(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('si la API falla, devuelve la última guardada con stale', async () => {
    fetchSpy.mockResolvedValue(apiRow(`${YEAR}-06-01`, 200, 210));
    await http().get(`/api/currencies/exchange-rates/blue/${YEAR}-06-01`).set(auth).expect(200);

    fetchSpy.mockRejectedValue(new Error('sin red'));
    const res = await http()
      .get(`/api/currencies/exchange-rates/blue/${YEAR}-06-20`)
      .set(auth)
      .expect(200);
    expect(res.body.stale).toBe(true);
    expect(res.body.rate).toEqual({
      casa: 'blue',
      date: `${YEAR}-06-01`,
      buy: '200.0000',
      sell: '210.0000',
    });
  });

  it('si la API no tiene la fecha (404) no inventa un valor', async () => {
    fetchSpy.mockResolvedValue(new Response('{}', { status: 404 }));
    const res = await http()
      .get(`/api/currencies/exchange-rates/oficial/${YEAR}-12-25`)
      .set(auth)
      .expect(200);
    expect(res.body).toEqual({ requestedDate: `${YEAR}-12-25`, rate: null, stale: false });
  });

  it('carga un rango: trae solo lo que falta y no repite lo guardado', async () => {
    // 3 días: el 1 y el 2 existen, el 3 no está publicado (404).
    fetchSpy.mockImplementation(async (input: string | URL | Request) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.endsWith(`/${YEAR}/01/03`)) return new Response('{}', { status: 404 });
      const day = url.slice(-5).replace('/', '-');
      return apiRow(`${YEAR}-${day}`, 300, 310);
    });

    const first = await http()
      .post('/api/currencies/exchange-rates/load')
      .set(auth)
      .send({ casa: 'turista', from: `${YEAR}-01-01`, to: `${YEAR}-01-03` })
      .expect(201);
    expect(first.body).toEqual({ days: 3, alreadyStored: 0, fetched: 2, unavailable: 1 });

    fetchSpy.mockClear();
    const second = await http()
      .post('/api/currencies/exchange-rates/load')
      .set(auth)
      .send({ casa: 'turista', from: `${YEAR}-01-01`, to: `${YEAR}-01-03` })
      .expect(201);
    // Los 2 días guardados salen de la caché; el 3 se vuelve a consultar porque no hay dato.
    expect(second.body).toEqual({ days: 3, alreadyStored: 2, fetched: 0, unavailable: 1 });
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('valida casa, fechas y el máximo de días', async () => {
    await http().get(`/api/currencies/exchange-rates/bitcoin/${YEAR}-01-01`).set(auth).expect(400);
    await http().get(`/api/currencies/exchange-rates/blue/2026-02-30x`).set(auth).expect(400);
    await http()
      .post('/api/currencies/exchange-rates/load')
      .set(auth)
      .send({ casa: 'blue', from: `${YEAR}-02-01`, to: `${YEAR}-01-01` })
      .expect(400);
    await http()
      .post('/api/currencies/exchange-rates/load')
      .set(auth)
      .send({ casa: 'blue', from: `${YEAR}-01-01`, to: `1991-01-02` })
      .expect(400);
  });

  it('pide autenticación', async () => {
    await http().get(`/api/currencies/exchange-rates/blue/${YEAR}-01-01`).expect(401);
  });
});
