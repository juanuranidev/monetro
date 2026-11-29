import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('auth', () => {
  let app: INestApplication;
  const email = `test-${Date.now()}@monetro.test`;
  const password = 'clave-segura-123';

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());
  const refreshCookie = (res: request.Response) =>
    ([] as string[])
      .concat(res.headers['set-cookie'] ?? [])
      .find((c) => c.startsWith('refresh_token='))!
      .split(';')[0];

  it('valida el body con el formato de error único', async () => {
    const res = await http().post('/api/auth/register').send({ email: 'x' }).expect(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.issues.map((i: { path: string }) => i.path)).toContain('email');
  });

  it('registra, entra, rota el refresh token y cierra sesión', async () => {
    const reg = await http()
      .post('/api/auth/register')
      .send({ name: 'Test', email, password })
      .expect(201);
    expect(reg.body.user.email).toBe(email);
    expect(reg.headers['set-cookie']?.[0]).toMatch(/HttpOnly/);

    await http().post('/api/auth/register').send({ name: 'Otro', email, password }).expect(409);
    const bad = await http().post('/api/auth/login').send({ email, password: 'mala' }).expect(401);
    expect(bad.body.error.code).toBe('INVALID_CREDENTIALS');

    const login = await http()
      .post('/api/auth/login')
      .send({ email: email.toUpperCase(), password })
      .expect(200);
    await http().get('/api/users/me').expect(401);
    const me = await http()
      .get('/api/users/me')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .expect(200);
    expect(me.body).toEqual(login.body.user);

    const first = refreshCookie(login);
    const refreshed = await http().post('/api/auth/refresh').set('Cookie', first).expect(200);
    const second = refreshCookie(refreshed);
    expect(second).not.toBe(first);

    // Reusar un refresh token ya rotado cierra todas las sesiones, incluida la nueva.
    await http().post('/api/auth/refresh').set('Cookie', first).expect(401);
    await http().post('/api/auth/refresh').set('Cookie', second).expect(401);

    const again = await http().post('/api/auth/login').send({ email, password }).expect(200);
    await http().post('/api/auth/logout').set('Cookie', refreshCookie(again)).expect(204);
    await http().post('/api/auth/refresh').set('Cookie', refreshCookie(again)).expect(401);
  });
});
