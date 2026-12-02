import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { sql } from 'drizzle-orm';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { DB, type Db } from '../../database/database.module.js';

// Año 1992: no choca con datos reales. La cotización se mockea y las filas se borran al final.
const DAY = '1992-03-10';

async function clearRates(db: Db) {
  // Por SQL directo: la tabla es de currencies y no se importa desde otro módulo.
  await db.execute(
    sql`delete from exchange_rates where date >= '1992-01-01' and date < '1993-01-01'`,
  );
}

describe('movimientos en USD', () => {
  let app: INestApplication;
  let db: Db;
  let auth: { Authorization: string };
  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    db = app.get(DB);
    await clearRates(db);
    const res = await http()
      .post('/api/auth/register')
      .send({ name: 'Usd', email: `usd-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });

  afterAll(async () => {
    await clearRates(db);
    await app.close();
  });

  it('pasa cada movimiento a USD con el dólar oficial venta de su día', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ casa: 'oficial', compra: 990, venta: 1000, fecha: DAY }), {
        status: 200,
      }),
    );
    try {
      const account = await http()
        .post('/api/accounts')
        .set(auth)
        .send({ name: 'Banco', currency: 'ARS', initialBalance: '0' })
        .expect(201);
      await http()
        .post('/api/transactions')
        .set(auth)
        .send({
          type: 'expense',
          amount: '1000',
          currency: 'ARS',
          description: 'Almuerzo',
          occurredAt: `${DAY}T12:00:00-03:00`,
          accountId: account.body.id,
          creditCardId: null,
          categoryId: null,
          destinationCbu: null,
          excludeFromStats: false,
        })
        .expect(201);

      const res = await http()
        .get(`/api/transactions?accountId=${account.body.id}`)
        .set(auth)
        .expect(200);
      expect(res.body.items[0]).toMatchObject({
        usdRate: '1000.0000',
        usdAmount: '1.00',
      });
      expect(res.body.totalsUsd).toEqual({ income: '0.00', expense: '1.00' });

      const details = await http()
        .get(`/api/transactions/${res.body.items[0].id}/details`)
        .set(auth)
        .expect(200);
      expect(details.body.usd).toEqual({
        casa: 'oficial',
        rate: '1000.0000',
        rateDate: DAY,
        amount: '1.00',
      });
      expect(details.body.appliedRules).toEqual([]);
      expect(fetchSpy).toHaveBeenCalled();
    } finally {
      fetchSpy.mockRestore();
    }
  });
});
