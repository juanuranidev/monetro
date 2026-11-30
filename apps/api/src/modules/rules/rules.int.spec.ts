import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('reglas', () => {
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
        name: 'Reglas',
        email: `reglas-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });
  afterAll(() => app.close());

  it('categoriza al crear, respeta lo elegido a mano, ordena y aplica a existentes', async () => {
    const account = (
      await http()
        .post('/api/accounts')
        .set(auth)
        .send({ name: 'Banco', currency: 'ARS' })
        .expect(201)
    ).body;
    const cats = (await http().get('/api/categories').set(auth)).body as {
      id: string;
      name: string;
    }[];
    const transporte = cats.find((c) => c.name === 'Transporte')!.id;
    const salidas = cats.find((c) => c.name === 'Restaurantes')!.id;
    const tx = (description: string, extra: object = {}) =>
      http()
        .post('/api/transactions')
        .set(auth)
        .send({
          type: 'expense',
          amount: '1500',
          currency: 'ARS',
          description,
          occurredAt: '2026-11-20T12:00:00-03:00',
          accountId: account.id,
          ...extra,
        })
        .expect(201)
        .then((r) => r.body);

    // Un movimiento anterior a la regla, para "aplicar a existentes".
    const before = await tx('uber trip viejo');

    const invalid = await http()
      .post('/api/rules')
      .set(auth)
      .send({
        name: 'x',
        conditions: [{ field: 'amount', operator: 'contains', value: 'a' }],
        actions: [],
      })
      .expect(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const uber = (
      await http()
        .post('/api/rules')
        .set(auth)
        .send({
          name: 'Uber',
          conditions: [{ field: 'description', operator: 'contains', value: 'UBER' }],
          actions: [{ type: 'set_category', categoryId: transporte }],
        })
        .expect(201)
    ).body;
    const caros = (
      await http()
        .post('/api/rules')
        .set(auth)
        .send({
          name: 'Caros',
          conditions: [{ field: 'amount', operator: 'gt', value: '1000' }],
          actions: [{ type: 'set_category', categoryId: salidas }, { type: 'exclude_from_stats' }],
        })
        .expect(201)
    ).body;
    expect([uber.priority, caros.priority]).toEqual([1, 2]);

    // Uber tiene prioridad para la categoría; "Caros" igual suma la exclusión.
    expect(await tx('UBER *TRIP')).toMatchObject({
      categoryId: transporte,
      excludeFromStats: true,
    });
    // Lo que el usuario elige a mano no se pisa.
    expect(await tx('Uber', { categoryId: salidas })).toMatchObject({ categoryId: salidas });

    // Al invertir el orden, gana "Caros".
    await http()
      .put('/api/rules/order')
      .set(auth)
      .send({ ids: [caros.id, uber.id] })
      .expect(200);
    expect(await tx('uber de nuevo')).toMatchObject({ categoryId: salidas });
    await http()
      .put('/api/rules/order')
      .set(auth)
      .send({ ids: [uber.id] })
      .expect(400);

    // Una regla apagada no corre.
    await http().patch(`/api/rules/${caros.id}`).set(auth).send({ enabled: false }).expect(200);
    expect(await tx('Kiosco')).toMatchObject({ categoryId: null, excludeFromStats: false });

    // Aplicar a existentes pisa la categoría de los que coinciden.
    const applied = await http()
      .post(`/api/transactions/apply-rule/${uber.id}`)
      .set(auth)
      .expect(200);
    expect(applied.body.updated).toBe(4);
    const { items: list } = (await http().get('/api/transactions').set(auth)).body as {
      items: { id: string; categoryId: string | null }[];
    };
    expect(list.find((t) => t.id === before.id)?.categoryId).toBe(transporte);
  });

  it('aplicar a existentes ignora las reglas deshabilitadas', async () => {
    const account = (
      await http()
        .post('/api/accounts')
        .set(auth)
        .send({ name: 'Efectivo', currency: 'ARS' })
        .expect(201)
    ).body;
    const cats = (await http().get('/api/categories').set(auth)).body as {
      id: string;
      name: string;
    }[];
    const salidas = cats.find((c) => c.name === 'Restaurantes')!.id;
    // Descripción única: el filtro de la regla solo alcanza a este movimiento.
    const movimiento = (
      await http()
        .post('/api/transactions')
        .set(auth)
        .send({
          type: 'expense',
          amount: '800',
          currency: 'ARS',
          description: 'Kiosco ZZQX',
          occurredAt: '2026-11-21T12:00:00-03:00',
          accountId: account.id,
        })
        .expect(201)
    ).body;
    const regla = (
      await http()
        .post('/api/rules')
        .set(auth)
        .send({
          name: 'ZZQX',
          conditions: [{ field: 'description', operator: 'contains', value: 'zzqx' }],
          actions: [{ type: 'set_category', categoryId: salidas }, { type: 'exclude_from_stats' }],
        })
        .expect(201)
    ).body;
    const estado = async () =>
      (
        (await http().get('/api/transactions').set(auth)).body as {
          items: { id: string; categoryId: string | null; excludeFromStats: boolean }[];
        }
      ).items.find((t) => t.id === movimiento.id);

    await http().patch(`/api/rules/${regla.id}`).set(auth).send({ enabled: false }).expect(200);
    const apagada = await http()
      .post(`/api/transactions/apply-rule/${regla.id}`)
      .set(auth)
      .expect(200);
    expect(apagada.body.updated).toBe(0);
    expect(await estado()).toMatchObject({ categoryId: null, excludeFromStats: false });

    await http().patch(`/api/rules/${regla.id}`).set(auth).send({ enabled: true }).expect(200);
    const encendida = await http()
      .post(`/api/transactions/apply-rule/${regla.id}`)
      .set(auth)
      .expect(200);
    expect(encendida.body.updated).toBe(1);
    expect(await estado()).toMatchObject({ categoryId: salidas, excludeFromStats: true });
  });

  it('exclusión: la regla solo completa lo que el usuario no eligió, las tarjetas no se excluyen y los totales respetan la cuenta excluida', async () => {
    const mk = (body: object) =>
      http()
        .post('/api/accounts')
        .set(auth)
        .send(body)
        .expect(201)
        .then((r) => r.body);
    const normal = await mk({ name: 'Cuenta ZZ', currency: 'ARS' });
    const excluida = await mk({ name: 'Cuenta ZZ excl', currency: 'ARS', excludeFromStats: true });
    const card = (
      await http()
        .post('/api/credit-cards')
        .set(auth)
        .send({
          accountId: normal.id,
          name: 'Visa ZZ',
          brand: 'visa',
          level: 'gold',
          limit: '100000',
        })
        .expect(201)
    ).body;
    await http()
      .post('/api/rules')
      .set(auth)
      .send({
        name: 'Excluir ZZREG',
        conditions: [{ field: 'description', operator: 'contains', value: 'ZZREG' }],
        actions: [{ type: 'exclude_from_stats' }],
      })
      .expect(201);

    const post = (o: object) =>
      http()
        .post('/api/transactions')
        .set(auth)
        .send({
          type: 'expense',
          amount: '100',
          currency: 'ARS',
          description: 'ZZREG',
          occurredAt: '2026-08-10T12:00:00-03:00',
          ...o,
        })
        .expect(201)
        .then((r) => r.body);

    // Sin elegir: la regla decide.
    expect(await post({ accountId: normal.id })).toMatchObject({ excludeFromStats: true });
    // Elegido a mano: manda el usuario, aunque la regla coincida.
    expect(await post({ accountId: normal.id, excludeFromStats: false })).toMatchObject({
      excludeFromStats: false,
    });
    // Consumo con tarjeta: nunca se excluye.
    expect(
      await post({ accountId: normal.id, creditCardId: card.id, description: 'ZZREG tarjeta' }),
    ).toMatchObject({ excludeFromStats: false });
    // Movimiento en cuenta excluida, no marcado: no suma en los totales del listado.
    await post({ accountId: excluida.id, description: 'ZZOTRO', excludeFromStats: false });

    const totals = (
      await http()
        .get('/api/transactions?from=2026-08-01T00:00:00-03:00&to=2026-08-31T23:59:59-03:00')
        .set(auth)
        .expect(200)
    ).body.totals as { currency: string; expense: string }[];
    // Solo cuentan el movimiento elegido a mano (100) y el consumo con tarjeta (100).
    expect(Number(totals.find((t) => t.currency === 'ARS')?.expense)).toBe(200);
  });
});
