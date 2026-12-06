import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { TransactionsApi } from './transactions.api.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('vínculo automático de transferencias al importar', () => {
  let app: INestApplication;

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('vincula solo cuando hay exactamente una pata de igual monto y día en otra cuenta', async () => {
    const headers = await signUp('autolink');
    const me = await request(app.getHttpServer()).get('/api/users/me').set(headers).expect(200);
    const userId: string = me.body.id;

    const newAccount = async (name: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/accounts')
          .set(headers)
          .send({ name, currency: 'ARS', initialBalance: '0' })
          .expect(201)
      ).body;
    const origen = await newAccount('Origen');
    const destino = await newAccount('Destino');
    const otra = await newAccount('Otra');

    const create = async (
      accountId: string,
      type: 'income' | 'expense',
      description: string,
      occurredAt: string,
    ) =>
      (
        await request(app.getHttpServer())
          .post('/api/transactions')
          .set(headers)
          .send({
            type,
            amount: '500',
            currency: 'ARS',
            description,
            occurredAt,
            accountId,
          })
          .expect(201)
      ).body;

    const salida = await create(
      origen.id,
      'expense',
      'Transferencia enviada',
      '2026-11-20T12:00:00-03:00',
    );
    const entrada = await create(
      destino.id,
      'income',
      'Transferencia recibida',
      '2026-11-20T15:00:00-03:00',
    );
    // Otra entrada de igual monto el mismo día: ahora hay dos candidatos y no se vincula nada.
    const segunda = await create(
      otra.id,
      'income',
      'Transferencia recibida',
      '2026-11-20T18:00:00-03:00',
    );

    const api = app.get(TransactionsApi);
    await api.autoLinkTransfers(userId, [salida.id]);
    const sinVinculo = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${origen.id}`)
      .set(headers)
      .expect(200);
    expect(sinVinculo.body.items[0].transferLinkId).toBeNull();

    // Se borra la segunda: queda una sola pata posible y se vincula.
    await request(app.getHttpServer())
      .delete(`/api/transactions/${segunda.id}`)
      .set(headers)
      .expect(204);
    await api.autoLinkTransfers(userId, [salida.id]);

    const list = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${destino.id}`)
      .set(headers)
      .expect(200);
    const linked = list.body.items.find((t: { id: string }) => t.id === entrada.id);
    expect(linked.transferLinkId).not.toBeNull();
    expect(linked.excludeFromStats).toBe(true);
  });

  it('al borrar una cuenta borra sus movimientos y desvincula la otra pata', async () => {
    const headers = await signUp('borrado-cuenta');
    const newAccount = async (name: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/accounts')
          .set(headers)
          .send({ name, currency: 'ARS', initialBalance: '0' })
          .expect(201)
      ).body;
    const origen = await newAccount('Origen');
    const destino = await newAccount('Destino');
    const create = async (accountId: string, type: 'income' | 'expense', description: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/transactions')
          .set(headers)
          .send({
            type,
            amount: '300',
            currency: 'ARS',
            description,
            occurredAt: '2026-11-21T12:00:00-03:00',
            accountId,
          })
          .expect(201)
      ).body;
    const salida = await create(origen.id, 'expense', 'Transferencia enviada');
    const entrada = await create(destino.id, 'income', 'Transferencia recibida');
    const me = await request(app.getHttpServer()).get('/api/users/me').set(headers).expect(200);
    await app.get(TransactionsApi).autoLinkTransfers(me.body.id, [salida.id]);

    await request(app.getHttpServer())
      .delete(`/api/accounts/${origen.id}`)
      .set(headers)
      .expect(204);

    const deleted = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${origen.id}`)
      .set(headers)
      .expect(200);
    expect(deleted.body.items).toHaveLength(0);
    const other = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${destino.id}`)
      .set(headers)
      .expect(200);
    const leg = other.body.items.find((t: { id: string }) => t.id === entrada.id);
    expect(leg.transferLinkId).toBeNull();
  });

  it('ignora candidatos que no son transferencia y los de cuentas borradas', async () => {
    const headers = await signUp('autolink-candidatos');
    const me = await request(app.getHttpServer()).get('/api/users/me').set(headers).expect(200);
    const newAccount = async (name: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/accounts')
          .set(headers)
          .send({ name, currency: 'ARS', initialBalance: '0' })
          .expect(201)
      ).body;
    const create = async (accountId: string, type: 'income' | 'expense', description: string) =>
      (
        await request(app.getHttpServer())
          .post('/api/transactions')
          .set(headers)
          .send({
            type,
            amount: '700',
            currency: 'ARS',
            description,
            occurredAt: '2026-11-22T12:00:00-03:00',
            accountId,
          })
          .expect(201)
      ).body;
    const origen = await newAccount('Origen');
    const salida = await create(origen.id, 'expense', 'Transferencia enviada');
    // Mismo monto y día pero no es transferencia: no cuenta como candidato.
    const otra = await newAccount('Otra');
    const ingreso = await create(otra.id, 'income', 'Ingreso');
    // Candidato de una cuenta borrada: tampoco cuenta.
    const borrada = await newAccount('Borrada');
    await create(borrada.id, 'income', 'Transferencia recibida');
    await request(app.getHttpServer())
      .delete(`/api/accounts/${borrada.id}`)
      .set(headers)
      .expect(204);

    await app.get(TransactionsApi).autoLinkTransfers(me.body.id, [salida.id]);

    const list = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${otra.id}`)
      .set(headers)
      .expect(200);
    const sinVincular = list.body.items.find((t: { id: string }) => t.id === ingreso.id);
    expect(sinVincular.transferLinkId).toBeNull();
    const origenList = await request(app.getHttpServer())
      .get(`/api/transactions?accountId=${origen.id}`)
      .set(headers)
      .expect(200);
    expect(origenList.body.items[0].transferLinkId).toBeNull();
  });
});
