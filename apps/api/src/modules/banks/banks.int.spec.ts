import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

const fixture = (name: string) =>
  fileURLToPath(new URL(`../fixed-deposits/parsers/fixtures/${name}`, import.meta.url));

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('bancos', () => {
  let app: INestApplication;
  let auth: { Authorization: string };
  let otherAuth: { Authorization: string };

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };
  const get = (headers: { Authorization: string }, url: string) =>
    request(app.getHttpServer()).get(url).set(headers);
  const post = (headers: { Authorization: string }, url: string, body: object) =>
    request(app.getHttpServer()).post(url).set(headers).send(body);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('bancos-dueno');
    otherAuth = await signUp('bancos-otro');
  });
  afterAll(() => app.close());

  it('el catálogo trae Santander disponible con plantilla y Galicia próximamente', async () => {
    const { body } = await get(auth, '/api/banks').expect(200);
    const santander = body.find((b: { slug: string }) => b.slug === 'santander');
    const galicia = body.find((b: { slug: string }) => b.slug === 'galicia');
    expect(santander).toMatchObject({
      status: 'disponible',
      fixedDepositImport: true,
      mailImport: true,
    });
    expect(galicia).toMatchObject({ status: 'proximamente', fixedDepositImport: false });
  });

  it('un banco propio no tiene plantilla y no se puede usar para importar', async () => {
    const created = (await post(auth, '/api/banks', { name: 'Caja local' }).expect(201)).body;
    expect(created).toMatchObject({ status: 'propio', fixedDepositImport: false, slug: null });

    const account = (
      await post(auth, '/api/accounts', {
        name: 'Caja',
        currency: 'ARS',
        initialBalance: '0',
        bankId: created.id,
      }).expect(201)
    ).body;
    expect(account.bankId).toBe(created.id);

    const rejected = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import')
      .set(auth)
      .field('bankId', created.id)
      .field('accountId', account.id)
      .attach('file', fixture('tenencia-ejemplo.xlsx'))
      .expect(400);
    expect(rejected.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('no se importa de un banco sin plantilla aunque la cuenta sea de ese banco', async () => {
    const galicia = (await get(auth, '/api/banks')).body.find(
      (b: { slug: string }) => b.slug === 'galicia',
    );
    const account = (
      await post(auth, '/api/accounts', {
        name: 'Galicia',
        currency: 'ARS',
        initialBalance: '0',
        bankId: galicia.id,
      }).expect(201)
    ).body;
    const res = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import/preview')
      .set(auth)
      .field('bankId', galicia.id)
      .field('accountId', account.id)
      .attach('file', fixture('tenencia-ejemplo.xlsx'))
      .expect(400);
    expect(res.body.error.message).toContain('Galicia');
  });

  it('la cuenta de origen tiene que ser de ese banco', async () => {
    const santander = (await get(auth, '/api/banks')).body.find(
      (b: { slug: string }) => b.slug === 'santander',
    );
    const sinBanco = (
      await post(auth, '/api/accounts', { name: 'Efectivo', currency: 'ARS', initialBalance: '0' }).expect(
        201,
      )
    ).body;
    const res = await request(app.getHttpServer())
      .post('/api/fixed-deposits/import/preview')
      .set(auth)
      .field('bankId', santander.id)
      .field('accountId', sinBanco.id)
      .attach('file', fixture('tenencia-ejemplo.xlsx'))
      .expect(400);
    expect(res.body.error.message).toBe('La cuenta de origen no es de ese banco');
  });

  it('no deja usar un banco ajeno al crear una cuenta', async () => {
    const ajeno = (await post(otherAuth, '/api/banks', { name: 'Ajeno' })).body;
    await post(auth, '/api/accounts', {
      name: 'Intento',
      currency: 'ARS',
      initialBalance: '0',
      bankId: ajeno.id,
    }).expect(404);
  });
});
