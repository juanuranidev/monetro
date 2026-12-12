import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';
import type { PaymentParties } from './domain/settlement.js';
import {
  MERCADOPAGO_CLIENT,
  type MercadoPagoClient,
  type MercadoPagoReport,
  MercadoPagoError,
} from './infrastructure/client.js';

// Token de prueba: no es un token real de Mercado Pago.
const TOKEN = 'APP_USR-prueba-000';
const ME = '900001';
const OTHER = '900002';

const HEADER =
  'SOURCE_ID;PAYMENT_METHOD_TYPE;TRANSACTION_TYPE;TRANSACTION_AMOUNT;TRANSACTION_DATE;FEE_AMOUNT;SETTLEMENT_DATE;REAL_AMOUNT;TAXES_AMOUNT;BUSINESS_UNIT;SUB_UNIT;MONEY_RELEASE_DATE';
// Un cobro con saldo, un retiro, una transferencia de otra persona y una carga propia desde el banco.
const CSV = [
  HEADER,
  '10;available_money;SETTLEMENT;500.00;2026-11-20T15:00:00.000-03:00;0.00;2026-11-20T15:00:00.000-03:00;500.00;0.00;;;',
  '11;;PAYOUTS;-200.00;2026-11-21T15:00:00.000-03:00;0.00;2026-11-21T15:00:00.000-03:00;-200.00;0.00;;;',
  '12;bank_transfer;SETTLEMENT;900.00;2026-11-22T15:00:00.000-03:00;0.00;2026-11-22T15:00:00.000-03:00;900.00;0.00;;;',
  '13;bank_transfer;SETTLEMENT;300.00;2026-11-23T15:00:00.000-03:00;0.00;2026-11-23T15:00:00.000-03:00;300.00;0.00;;;',
  '',
].join('\n');

const PARTIES: Record<string, PaymentParties> = {
  '12': { collectorId: ME, payerId: OTHER },
  '13': { collectorId: ME, payerId: ME },
};

let reports: MercadoPagoReport[] = [];
let tokenRejected = false;

const fakeClient: MercadoPagoClient = {
  me: async () => ({ id: ME, siteId: 'MLA' }),
  requestReport: async (_token, begin) => {
    // El reporte queda listo enseguida, para que el test no espere.
    reports.push({
      id: String(reports.length + 1),
      fileName: `reporte-${reports.length + 1}.csv`,
      status: 'processed',
      beginDate: begin,
      createdAt: new Date(),
      manual: true,
    });
  },
  reports: async () => {
    if (tokenRejected) throw new MercadoPagoError(401, 'Mercado Pago respondió 401');
    return reports;
  },
  downloadReport: async () => CSV,
  paymentParties: async (_token, id) => PARTIES[id] ?? null,
};

describe('integración Mercado Pago', () => {
  let app: INestApplication;
  let auth: { Authorization: string };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(MERCADOPAGO_CLIENT)
      .useValue(fakeClient)
      .compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Mp',
        email: `mp-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    auth = { Authorization: `Bearer ${res.body.accessToken}` };
  });
  afterAll(() => app.close());

  const http = () => request(app.getHttpServer());

  it('conecta, pide el reporte, importa las líneas y nivela el saldo', async () => {
    await http()
      .post('/api/mercadopago/connection')
      .set(auth)
      .send({ accessToken: TOKEN, currentBalance: '1700' })
      .expect(201);

    // El alta solo pide el reporte: la primera sincronización lo importa.
    await http().post('/api/mercadopago/connection/sync').set(auth).expect(202);

    const conn = (await http().get('/api/mercadopago/connection').set(auth).expect(200)).body;
    expect(conn.enabled).toBe(true);
    expect(conn.lastError).toBeNull();
    expect(conn.lastSyncAt).not.toBeNull();
    expect(JSON.stringify(conn)).not.toContain(TOKEN);

    const accounts = (await http().get('/api/accounts').set(auth).expect(200)).body as {
      id: string;
      name: string;
    }[];
    const account = accounts.find((a) => a.name === 'Mercado Pago');
    expect(account).toBeDefined();
    expect(account!.id).toBe(conn.accountId);

    const txs = (await http().get('/api/transactions').set(auth).expect(200)).body.items as {
      source: string;
      type: string;
      amount: string;
    }[];
    const mp = txs.filter((t) => t.source === 'mercadopago');
    expect(mp).toHaveLength(4);
    expect(mp.map((t) => t.type).sort()).toEqual(['expense', 'income', 'income', 'income']);
    // Saldo: 500 - 200 + 900 + 300 = 1500; el banco dice 1700: ajuste de 200 a favor.
    const adjust = txs.find((t) => t.source === 'adjustment');
    expect(adjust).toMatchObject({ type: 'income', amount: '200.0000' });
  });

  it('una segunda sincronización no duplica movimientos', async () => {
    const before = (await http().get('/api/transactions').set(auth)).body.items.length;
    // Pasó el intervalo desde el último reporte manual: «Revisar ahora» pide uno nuevo.
    const reportsBefore = reports.length;
    for (const r of reports) r.createdAt = new Date(Date.now() - 7 * 3_600_000);
    await http().post('/api/mercadopago/connection/sync').set(auth).expect(202);
    expect(reports).toHaveLength(reportsBefore + 1);
    const after = (await http().get('/api/transactions').set(auth)).body.items.length;
    expect(after).toBe(before);
  });

  it('el historial de pagos trae las líneas del usuario, sin tokens, y respeta el límite', async () => {
    const page = (await http().get('/api/mercadopago/payments').set(auth).expect(200)).body as {
      items: {
        id: string;
        status: string;
        detail: string | null;
        createdAt: string;
        transactionId: string | null;
      }[];
      total: number;
      limit: number;
      offset: number;
    };
    const all = page.items;
    expect(page.total).toBe(4);
    expect(page.limit).toBe(20);
    expect(all).toHaveLength(4);
    expect(all.every((p) => p.status === 'imported' && p.transactionId !== null)).toBe(true);
    expect(Object.keys(all[0]!).sort()).toEqual(
      ['createdAt', 'detail', 'id', 'status', 'transactionId'].sort(),
    );
    expect(JSON.stringify(all)).not.toContain(TOKEN);
    expect(JSON.stringify(all)).not.toContain('paymentId');

    const limited = (
      await http().get('/api/mercadopago/payments?limit=2&offset=1').set(auth).expect(200)
    ).body as { items: { id: string }[]; total: number; offset: number };
    expect(limited.items.map((p) => p.id)).toEqual(all.slice(1, 3).map((p) => p.id));
    expect(limited.total).toBe(4);
    expect(limited.offset).toBe(1);

    const pastEnd = (
      await http().get('/api/mercadopago/payments?limit=2&offset=10').set(auth).expect(200)
    ).body as { items: unknown[]; total: number };
    expect(pastEnd.items).toEqual([]);
    expect(pastEnd.total).toBe(4);

    // Más nuevas primero.
    const dates = all.map((p) => new Date(p.createdAt).getTime());
    expect([...dates].sort((a, b) => b - a)).toEqual(dates);

    await http().get('/api/mercadopago/payments?limit=500').set(auth).expect(400);
    await http().get('/api/mercadopago/payments?offset=-1').set(auth).expect(400);
  });

  it('el historial de pagos no muestra las líneas de otro usuario', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({
        name: 'Otro',
        email: `mp-otro-${Date.now()}@monetro.test`,
        password: 'clave-segura-123',
      })
      .expect(201);
    const other = { Authorization: `Bearer ${res.body.accessToken}` };
    const payments = (await http().get('/api/mercadopago/payments').set(other).expect(200)).body;
    expect(payments).toEqual({ items: [], total: 0, limit: 20, offset: 0 });
  });

  it('un token rechazado desactiva la conexión con un mensaje', async () => {
    tokenRejected = true;
    try {
      await http().post('/api/mercadopago/connection/sync').set(auth).expect(202);
      const conn = (await http().get('/api/mercadopago/connection').set(auth).expect(200)).body;
      expect(conn.enabled).toBe(false);
      expect(conn.lastError).toContain('rechazó el token');
    } finally {
      tokenRejected = false;
    }
  });

  it('desconectar conserva la cuenta y deja de mostrar la conexión', async () => {
    await http().delete('/api/mercadopago/connection').set(auth).expect(204);
    // Sin conexión, la API responde sin cuerpo (el cliente web lo lee como undefined).
    const conn = (await http().get('/api/mercadopago/connection').set(auth).expect(200)).body;
    expect(conn.id).toBeUndefined();
    const accounts = (await http().get('/api/accounts').set(auth)).body as { name: string }[];
    expect(accounts.some((a) => a.name === 'Mercado Pago')).toBe(true);
  });

  it('reconectar después de desconectar crea una cuenta nueva y vuelve a importar', async () => {
    const mpIds = async () =>
      ((await http().get('/api/accounts').set(auth)).body as { id: string; name: string }[])
        .filter((a) => a.name === 'Mercado Pago')
        .map((a) => a.id);
    const before = await mpIds();
    await http()
      .post('/api/mercadopago/connection')
      .set(auth)
      .send({ accessToken: TOKEN, currentBalance: '1700' })
      .expect(201);
    await http().post('/api/mercadopago/connection/sync').set(auth).expect(202);
    const after = await mpIds();
    expect(after).toHaveLength(before.length + 1);
    expect(after.filter((id) => !before.includes(id))).toHaveLength(1);
    const payments = (await http().get('/api/mercadopago/payments').set(auth).expect(200)).body as {
      total: number;
    };
    expect(payments.total).toBeGreaterThan(0);
  });

  it('desconectar borrando la cuenta quita la cuenta y el historial de pagos', async () => {
    const before = (await http().get('/api/mercadopago/payments').set(auth).expect(200)).body as {
      total: number;
    };
    expect(before.total).toBeGreaterThan(0);

    const mpCount = async () =>
      ((await http().get('/api/accounts').set(auth)).body as { name: string }[]).filter(
        (a) => a.name === 'Mercado Pago',
      ).length;
    const countBefore = await mpCount();
    await http().delete('/api/mercadopago/connection?deleteAccount=true').set(auth).expect(204);
    expect(await mpCount()).toBe(countBefore - 1);
    const after = (await http().get('/api/mercadopago/payments').set(auth).expect(200)).body as {
      total: number;
    };
    expect(after.total).toBe(0);
  });

  it('reconectar tras borrar la cuenta crea una cuenta nueva e importa de nuevo', async () => {
    const mpCount = async () =>
      ((await http().get('/api/accounts').set(auth)).body as { name: string }[]).filter(
        (a) => a.name === 'Mercado Pago',
      ).length;
    const countBefore = await mpCount();
    await http()
      .post('/api/mercadopago/connection')
      .set(auth)
      .send({ accessToken: TOKEN, currentBalance: '1700' })
      .expect(201);
    await http().post('/api/mercadopago/connection/sync').set(auth).expect(202);
    expect(await mpCount()).toBe(countBefore + 1);
    const payments = (await http().get('/api/mercadopago/payments').set(auth).expect(200)).body as {
      total: number;
    };
    expect(payments.total).toBeGreaterThan(0);
  });

  it('borrar la cuenta desde Cuentas y reconectar importa movimientos nuevos, sin tocar la cuenta borrada', async () => {
    const mpIds = async () =>
      ((await http().get('/api/accounts').set(auth)).body as { id: string; name: string }[])
        .filter((a) => a.name === 'Mercado Pago')
        .map((a) => a.id);
    await http().delete('/api/mercadopago/connection').set(auth).expect(204);
    const [deleted] = await mpIds();
    await http().delete(`/api/accounts/${deleted}`).set(auth).expect(204);

    await http()
      .post('/api/mercadopago/connection')
      .set(auth)
      .send({ accessToken: TOKEN, currentBalance: '1700' })
      .expect(201);

    const ids = await mpIds();
    expect(ids).not.toContain(deleted);
    const payments = (await http().get('/api/mercadopago/payments').set(auth).expect(200)).body as {
      total: number;
    };
    expect(payments.total).toBeGreaterThan(0);
  });
});
