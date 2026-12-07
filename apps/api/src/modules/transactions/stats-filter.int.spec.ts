import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('filtro de movimientos por estadísticas', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('separa los que cuentan en estadísticas de los excluidos', async () => {
    const tag = 'statsfilter';
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    const headers = { Authorization: `Bearer ${res.body.accessToken}` };

    const account = (
      await request(app.getHttpServer())
        .post('/api/accounts')
        .set(headers)
        .send({ name: 'Caja', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body;
    const create = async (description: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/transactions')
          .set(headers)
          .send({
            type: 'expense',
            amount: '100',
            currency: 'ARS',
            description,
            occurredAt: '2026-11-20T12:00:00-03:00',
            accountId: account.id,
          })
          .expect(201)
      ).body;
    const cuenta = await create('Cuenta normal');
    const excluida = await create('Excluida');
    await request(app.getHttpServer())
      .post('/api/transactions/set-stats')
      .set(headers)
      .send({ ids: [excluida.id], excludeFromStats: true })
      .expect(200);

    const list = async (stats?: 'counted' | 'excluded') =>
      (
        await request(app.getHttpServer())
          .get('/api/transactions')
          .query(stats ? { stats } : {})
          .set(headers)
          .expect(200)
      ).body.items.map((i: { id: string }) => i.id);

    expect(await list()).toEqual(expect.arrayContaining([cuenta.id, excluida.id]));
    expect(await list('counted')).toEqual([cuenta.id]);
    expect(await list('excluded')).toEqual([excluida.id]);
  });
});
