import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('tutoriales por usuario', () => {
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
        name: 'Tutoriales',
        email: `tutoriales-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });
  afterAll(() => app.close());

  it('arranca sin tutoriales vistos y acumula las claves marcadas', async () => {
    await http().get('/api/users/me/tutorials').set(auth).expect(200, { seen: [] });

    await http()
      .post('/api/users/me/tutorials/seen')
      .set(auth)
      .send({ keys: ['dashboard'] })
      .expect(201, { seen: ['dashboard'] });

    // Marcar de nuevo no duplica y no borra lo anterior.
    await http()
      .post('/api/users/me/tutorials/seen')
      .set(auth)
      .send({ keys: ['dashboard', 'cuentas'] })
      .expect(201, { seen: ['dashboard', 'cuentas'] });

    await http()
      .get('/api/users/me/tutorials')
      .set(auth)
      .expect(200, { seen: ['dashboard', 'cuentas'] });
  });

  it('rechaza claves que no existen', async () => {
    await http()
      .post('/api/users/me/tutorials/seen')
      .set(auth)
      .send({ keys: ['no-existe'] })
      .expect(400);
    await http().post('/api/users/me/tutorials/seen').set(auth).send({ keys: [] }).expect(400);
  });

  it('reinicia todos los tutoriales', async () => {
    await http().delete('/api/users/me/tutorials').set(auth).expect(200, { seen: [] });
    await http().get('/api/users/me/tutorials').set(auth).expect(200, { seen: [] });
  });

  it('pide sesión', async () => {
    await http().get('/api/users/me/tutorials').expect(401);
  });

  it('arranca con el equivalente en dólares apagado y cambia solo lo que se envía', async () => {
    await http().get('/api/users/me/settings').set(auth).expect(200, {
      importMode: 'pending_review',
      showUsdEquivalent: false,
      dateFormat: 'dd mmm yyyy',
      fullDescriptions: false,
      descriptionMaxChars: null,
      propagateTransferCategory: true,
      includeAccruedInterest: true,
      transferMatchMode: 'suggest',
      transferMatchDays: 0,
      transferMatchDescription: true,
      transferMatchKeywords: ['transferencia', 'envio de dinero', 'transf recibida', 'debin'],
      equivalentCurrency: null,
    });

    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ showUsdEquivalent: true })
      .expect(200, {
        importMode: 'pending_review',
        showUsdEquivalent: true,
        dateFormat: 'dd mmm yyyy',
        fullDescriptions: false,
        descriptionMaxChars: null,
        propagateTransferCategory: true,
        includeAccruedInterest: true,
        transferMatchMode: 'suggest',
        transferMatchDays: 0,
        transferMatchDescription: true,
        transferMatchKeywords: ['transferencia', 'envio de dinero', 'transf recibida', 'debin'],
        equivalentCurrency: null,
      });

    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ importMode: 'confirmed' })
      .expect(200, {
        importMode: 'confirmed',
        showUsdEquivalent: true,
        dateFormat: 'dd mmm yyyy',
        fullDescriptions: false,
        descriptionMaxChars: null,
        propagateTransferCategory: true,
        includeAccruedInterest: true,
        transferMatchMode: 'suggest',
        transferMatchDays: 0,
        transferMatchDescription: true,
        transferMatchKeywords: ['transferencia', 'envio de dinero', 'transf recibida', 'debin'],
        equivalentCurrency: null,
      });
  });

  it('guarda el formato de fecha elegido y solo acepta los de la lista', async () => {
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ dateFormat: 'dd/mm/yyyy', fullDescriptions: false })
      .expect(200);
    await http().get('/api/users/me/settings').set(auth).expect(200, {
      importMode: 'confirmed',
      showUsdEquivalent: true,
      dateFormat: 'dd/mm/yyyy',
      fullDescriptions: false,
      descriptionMaxChars: null,
      propagateTransferCategory: true,
      includeAccruedInterest: true,
      transferMatchMode: 'suggest',
      transferMatchDays: 0,
      transferMatchDescription: true,
      transferMatchKeywords: ['transferencia', 'envio de dinero', 'transf recibida', 'debin'],
      equivalentCurrency: null,
    });
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ dateFormat: 'mm/dd/yyyy', fullDescriptions: false })
      .expect(400);
  });

  it('guarda el largo de descripción elegido y acepta null para automático', async () => {
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ descriptionMaxChars: 40 })
      .expect(200);
    await http()
      .get('/api/users/me/settings')
      .set(auth)
      .expect(200)
      .expect((res) => {
        expect(res.body.descriptionMaxChars).toBe(40);
      });
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ descriptionMaxChars: null })
      .expect(200)
      .expect((res) => {
        expect(res.body.descriptionMaxChars).toBeNull();
      });
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ descriptionMaxChars: 3 })
      .expect(400);
  });

  it('guarda las preferencias de emparejado de transferencias y valida sus límites', async () => {
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ transferMatchMode: 'auto', transferMatchDays: 2, transferMatchKeywords: ['debin'] })
      .expect(200)
      .expect((res) => {
        expect(res.body.transferMatchMode).toBe('auto');
        expect(res.body.transferMatchDays).toBe(2);
        expect(res.body.transferMatchKeywords).toEqual(['debin']);
      });
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ transferMatchDays: 9 })
      .expect(400);
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ transferMatchKeywords: [] })
      .expect(400);
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ transferMatchMode: 'x' })
      .expect(400);
  });

  it('rechaza valores inválidos', async () => {
    await http()
      .patch('/api/users/me/settings')
      .set(auth)
      .send({ showUsdEquivalent: 'sí' })
      .expect(400);
  });
});
