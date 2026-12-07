import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { sql } from 'drizzle-orm';
import { type Db, DB } from '../../database/database.module.js';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('categoría de una transferencia entre cuentas propias', () => {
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

  /** Arma dos patas vinculadas (salida en una cuenta, entrada en otra) y devuelve sus ids y categorías. */
  const setup = async (tag: string) => {
    const headers = await signUp(tag);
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
    const categorias = (await request(app.getHttpServer()).get('/api/categories').set(headers))
      .body as { id: string }[];

    const create = async (accountId: string, type: 'income' | 'expense') =>
      (
        await request(app.getHttpServer())
          .post('/api/transactions')
          .set(headers)
          .send({
            type,
            amount: '500',
            currency: 'ARS',
            description: 'Movimiento de prueba',
            occurredAt: '2026-11-20T12:00:00-03:00',
            accountId,
          })
          .expect(201)
      ).body;
    const salida = await create(origen.id, 'expense');
    const entrada = await create(destino.id, 'income');
    await request(app.getHttpServer())
      .post(`/api/transactions/${salida.id}/transfer-link`)
      .set(headers)
      .send({ otherId: entrada.id })
      .expect(201);

    const details = (id: string) =>
      request(app.getHttpServer())
        .get(`/api/transactions/${id}/details`)
        .set(headers)
        .expect(200)
        .then((r) => r.body);
    const categorize = (id: string, categoryId: string | null) =>
      request(app.getHttpServer())
        .patch(`/api/transactions/${id}`)
        .set(headers)
        .send({ categoryId })
        .expect(200);
    const setPreference = (propagateTransferCategory: boolean) =>
      request(app.getHttpServer())
        .patch('/api/users/me/settings')
        .set(headers)
        .send({ propagateTransferCategory })
        .expect(200);

    return {
      headers,
      salidaId: salida.id as string,
      entradaId: entrada.id as string,
      categoria1: categorias[0].id,
      categoria2: categorias[1].id,
      details,
      categorize,
      setPreference,
    };
  };

  it('por defecto la preferencia está activada', async () => {
    const { headers } = await setup('catdefault');
    const { body } = await request(app.getHttpServer())
      .get('/api/users/me/settings')
      .set(headers)
      .expect(200);
    expect(body.propagateTransferCategory).toBe(true);
  });

  it('con la preferencia activada, la misma categoría queda en las dos patas (reemplaza la anterior)', async () => {
    const t = await setup('catprop');
    // La otra pata ya tenía otra categoría: igual se reemplaza.
    await t.categorize(t.entradaId, t.categoria2);
    await t.categorize(t.salidaId, t.categoria1);

    const salida = await t.details(t.salidaId);
    const entrada = await t.details(t.entradaId);
    expect(salida.transaction.categoryId).toBe(t.categoria1);
    expect(entrada.transaction.categoryId).toBe(t.categoria1);
    // Vinculadas, siguen fuera de estadísticas: la propagación no cambia eso.
    expect(salida.transaction.excludeFromStats).toBe(true);
    expect(entrada.transaction.excludeFromStats).toBe(true);
  });

  it('con la preferencia activada, quitar la categoría también la quita de la otra pata', async () => {
    const t = await setup('catnull');
    await t.categorize(t.salidaId, t.categoria1);
    await t.categorize(t.salidaId, null);
    expect((await t.details(t.entradaId)).transaction.categoryId).toBeNull();
  });

  it('con la preferencia desactivada, la otra pata no cambia', async () => {
    const t = await setup('catoff');
    await t.setPreference(false);
    await t.categorize(t.entradaId, t.categoria2);
    await t.categorize(t.salidaId, t.categoria1);

    expect((await t.details(t.salidaId)).transaction.categoryId).toBe(t.categoria1);
    expect((await t.details(t.entradaId)).transaction.categoryId).toBe(t.categoria2);
  });

  it('al volver a activarla, la propagación vuelve a aplicarse', async () => {
    const t = await setup('catback');
    await t.setPreference(false);
    await t.categorize(t.salidaId, t.categoria1);
    expect((await t.details(t.entradaId)).transaction.categoryId).toBeNull();

    await t.setPreference(true);
    await t.categorize(t.salidaId, t.categoria2);
    expect((await t.details(t.entradaId)).transaction.categoryId).toBe(t.categoria2);
  });
  it('si falla la otra pata, no queda guardada ninguna: todo o nada', async () => {
    const t = await setup('catrollback');
    const db = app.get<Db>(DB);
    // Falla solo al tocar la entrada: la salida se guarda primero y la propagación se cae.
    await db.execute(
      sql.raw(`CREATE OR REPLACE FUNCTION falla_entrada_prueba() RETURNS trigger AS $$
        BEGIN
          IF OLD.id = '${t.entradaId}' AND NEW.category_id IS DISTINCT FROM OLD.category_id THEN
            RAISE EXCEPTION 'fallo de prueba';
          END IF;
          RETURN NEW;
        END $$ LANGUAGE plpgsql`),
    );
    await db.execute(
      sql.raw(
        'CREATE TRIGGER falla_entrada_prueba BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION falla_entrada_prueba()',
      ),
    );
    try {
      await request(app.getHttpServer())
        .patch(`/api/transactions/${t.salidaId}`)
        .set(t.headers)
        .send({ categoryId: t.categoria1 })
        .expect(500);
      expect((await t.details(t.salidaId)).transaction.categoryId).toBeNull();
      expect((await t.details(t.entradaId)).transaction.categoryId).toBeNull();
    } finally {
      await db.execute(sql.raw('DROP TRIGGER IF EXISTS falla_entrada_prueba ON transactions'));
      await db.execute(sql.raw('DROP FUNCTION IF EXISTS falla_entrada_prueba()'));
    }
  });
});
