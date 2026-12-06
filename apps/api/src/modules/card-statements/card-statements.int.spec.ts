import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import { paymentKey } from './card-statements.api.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
const RESUMEN = readFileSync(
  fileURLToPath(new URL('./fixtures/resumen-visa-4242.xlsx', import.meta.url)),
);
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('carga de resúmenes de tarjeta', () => {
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
  const api = (headers: { Authorization: string }) => ({
    get: (url: string) => request(app.getHttpServer()).get(url).set(headers),
    post: (url: string, body: object) =>
      request(app.getHttpServer()).post(url).set(headers).send(body),
    patch: (url: string, body: object) =>
      request(app.getHttpServer()).patch(url).set(headers).send(body),
    upload: (
      url: string,
      file: Buffer,
      name = 'resumen.xlsx',
      fields: Record<string, string> = {},
    ) => {
      let req = request(app.getHttpServer()).post(url).set(headers).attach('file', file, {
        filename: name,
        contentType: XLSX,
      });
      // Sin período explícito, las pruebas usan "todo lo que haya" (la v1 por defecto es el mes actual).
      const withRange = { range: '{"mode":"all"}', ...fields };
      for (const [k, v] of Object.entries(withRange)) req = req.field(k, v);
      return req;
    },
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('resumen');
    otherAuth = await signUp('sin-tarjeta');
  });
  afterAll(() => app.close());

  it('compara, corrige, agrega, marca el faltante y crea el pago una sola vez', async () => {
    const a = api(auth);
    const account = (
      await a.post('/api/accounts', {
        name: 'Santander',
        currency: 'ARS',
        initialBalance: '200000',
      })
    ).body;
    const card = (
      await a.post('/api/credit-cards', {
        accountId: account.id,
        name: 'Visa test',
        brand: 'visa',
        level: 'gold',
        lastFour: '4242',
      })
    ).body;
    const tx = (over: object) =>
      a.post('/api/transactions', {
        type: 'expense',
        currency: 'ARS',
        categoryId: null,
        destinationCbu: null,
        excludeFromStats: undefined,
        accountId: account.id,
        creditCardId: card.id,
        ...over,
      });
    // Ya cargados desde un aviso: uno igual, uno con otro monto, uno que el resumen no trae.
    const tiendauno = (
      await tx({
        amount: '45000',
        description: 'Merpago*tiendauno',
        occurredAt: '2026-10-16T12:00:00-03:00',
      })
    ).body;
    const market = (
      await tx({
        amount: '12000',
        description: 'Pedidosya*market',
        occurredAt: '2026-10-18T12:00:00-03:00',
      })
    ).body;
    const fantasma = (
      await tx({
        amount: '999',
        description: 'Comercio que no está',
        occurredAt: '2026-11-01T12:00:00-03:00',
      })
    ).body;
    await tx({ amount: '4200', description: 'Uber trip', occurredAt: '2026-11-02T12:00:00-03:00' });
    // Fuera del período del resumen: no se toca.
    await tx({ amount: '777', description: 'Viejo', occurredAt: '2026-08-01T12:00:00-03:00' });

    const preview = (await a.upload('/api/card-statements/preview', RESUMEN).expect(200)).body;
    expect(preview).toMatchObject({
      canApply: true,
      warnings: [],
      statement: { closingDate: '2026-11-15', dueDate: '2026-11-25', cardTotalPesos: '83680.17' },
      payments: [{ amount: '150000.00', exists: false }],
    });
    const count = (kind: string) =>
      preview.operations.filter((o: { kind: string }) => o.kind === kind).length;
    expect(count('add')).toBe(8);
    expect(count('update')).toBe(2);
    expect(count('keep')).toBe(1);
    expect(count('missing')).toBe(1);
    const missing = preview.operations.find((o: { kind: string }) => o.kind === 'missing');
    expect(missing.transactionId).toBe(fantasma.id);

    // El pago sin movimiento solo se crea si la persona lo marca: la web manda su clave en createPayments.
    const createPayments = JSON.stringify(
      preview.payments.filter((p: { exists: boolean }) => !p.exists).map(paymentKey),
    );
    const first = (
      await a
        .upload('/api/card-statements/apply', RESUMEN, 'resumen.xlsx', { createPayments })
        .expect(200)
    ).body;
    expect(first).toMatchObject({
      added: 8,
      updated: 2,
      markedPending: 1,
      deleted: 0,
      payments: 1,
      closingDay: 15,
      dueDay: 25,
    });

    // Se corrigió lo que difería; lo que no está en el resumen quedó pendiente, no borrado.
    const list = (await a.get(`/api/transactions?accountId=${account.id}&limit=100`)).body.items;
    const byId = (id: string) => list.find((t: { id: string }) => t.id === id);
    expect(byId(tiendauno.id)).toMatchObject({
      description: 'Merpago*tiendauno (cuota 3 de 6)',
      status: 'confirmed',
    });
    expect(Number(byId(market.id).amount)).toBe(12345.67);
    expect(byId(fantasma.id).status).toBe('pending_review');
    const pago = list.find((t: { description: string }) =>
      t.description.startsWith('Pago de tarjeta'),
    );
    expect(Number(pago.amount)).toBe(150000);
    expect(pago.creditCardId).toBeNull();
    // El pago baja el saldo de la cuenta: 200.000 - 150.000.
    const balance = (await a.get('/api/reporting/account-balances')).body.find(
      (b: { accountId: string }) => b.accountId === account.id,
    ).balance;
    expect(Number(balance)).toBe(50000);

    // Aplicar otra vez no duplica nada.
    const again = (await a.upload('/api/card-statements/apply', RESUMEN).expect(200)).body;
    expect(again).toMatchObject({
      added: 0,
      updated: 0,
      markedPending: 0,
      deleted: 0,
      payments: 0,
    });

    // Lo pendiente se puede borrar a pedido del usuario.
    const deleted = (
      await a.upload('/api/card-statements/apply', RESUMEN, 'resumen.xlsx', {
        removeIds: JSON.stringify([fantasma.id]),
      })
    ).body;
    expect(deleted.deleted).toBe(1);
    expect(
      (await a.get(`/api/transactions?accountId=${account.id}&limit=100`)).body.items.some(
        (t: { id: string }) => t.id === fantasma.id,
      ),
    ).toBe(false);
  });

  it('un período que no cruza el resumen no aplica nada y avisa', async () => {
    const a = api(auth);
    const preview = (
      await a
        .upload('/api/card-statements/preview', RESUMEN, 'resumen.xlsx', {
          range: '{"mode":"month","month":"2000-01"}',
        })
        .expect(200)
    ).body;
    expect(preview.canApply).toBe(false);
    expect(preview.warnings.join(' ')).toMatch(/período elegido/);
    expect(preview.range).toEqual({ from: '2000-01-01', to: '2000-01-31' });
    await a
      .upload('/api/card-statements/apply', RESUMEN, 'resumen.xlsx', {
        range: '{"mode":"month","month":"2000-01"}',
      })
      .expect(400);
  });

  it('no aplica un resumen de otra marca y no acepta PDF', async () => {
    const a = api(auth);
    const cards = (await a.get('/api/credit-cards')).body;
    const card = cards.find((c: { lastFour: string }) => c.lastFour === '4242');
    await a.patch(`/api/credit-cards/${card.id}`, { brand: 'mastercard' }).expect(200);
    const preview = (await a.upload('/api/card-statements/preview', RESUMEN).expect(200)).body;
    expect(preview.canApply).toBe(false);
    const apply = await a.upload('/api/card-statements/apply', RESUMEN).expect(400);
    expect(apply.body.error.code).toBe('VALIDATION_ERROR');
    await a.patch(`/api/credit-cards/${card.id}`, { brand: 'visa' }).expect(200);

    const pdf = await a
      .upload('/api/card-statements/preview', Buffer.from('%PDF-1.4'), 'resumen.pdf')
      .expect(400);
    expect(pdf.body.error.message).toContain('Excel');
  });

  it('avisa si no hay una tarjeta con esos últimos 4 números', async () => {
    const res = await api(otherAuth).upload('/api/card-statements/preview', RESUMEN).expect(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});
