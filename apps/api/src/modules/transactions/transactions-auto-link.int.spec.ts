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

  const setSettings = (headers: { Authorization: string }, body: Record<string, unknown>) =>
    request(app.getHttpServer())
      .patch('/api/users/me/settings')
      .set(headers)
      .send(body)
      .expect(200);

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

    // Las tres ya están cargadas; recién ahora se prende el modo automático.
    await setSettings(headers, { transferMatchMode: 'auto' });
    const api = app.get(TransactionsApi);
    await api.matchTransfers(userId, [salida.id]);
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
    await api.matchTransfers(userId, [salida.id]);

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
    await app.get(TransactionsApi).matchTransfers(me.body.id, [salida.id]);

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
    await setSettings(headers, { transferMatchMode: 'auto' });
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

    await app.get(TransactionsApi).matchTransfers(me.body.id, [salida.id]);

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

  describe('según las preferencias', () => {
    const setup = async (tag: string, settings: Record<string, unknown>) => {
      const headers = await signUp(tag);
      await setSettings(headers, settings);
      const me = await request(app.getHttpServer()).get('/api/users/me').set(headers).expect(200);
      const account = async (name: string) =>
        (
          await request(app.getHttpServer())
            .post('/api/accounts')
            .set(headers)
            .send({ name, currency: 'ARS', initialBalance: '0' })
            .expect(201)
        ).body.id as string;
      const create = async (
        accountId: string,
        type: 'income' | 'expense',
        description: string,
        occurredAt: string,
        amount = '900',
      ) =>
        (
          await request(app.getHttpServer())
            .post('/api/transactions')
            .set(headers)
            .send({ type, amount, currency: 'ARS', description, occurredAt, accountId })
            .expect(201)
        ).body as { id: string };
      const linked = async (id: string) => {
        const res = await request(app.getHttpServer())
          .get('/api/transactions?limit=100')
          .set(headers)
          .expect(200);
        return res.body.items.find((t: { id: string }) => t.id === id).transferLinkId !== null;
      };
      return { headers, userId: me.body.id as string, account, create, linked };
    };

    it('reconoce un DEBIN de Santander contra una transferencia de Mercado Pago', async () => {
      const t = await setup('autolink-debin', { transferMatchMode: 'auto' });
      const santander = await t.account('Santander');
      const mp = await t.account('Mercado Pago');
      const debito = await t.create(
        santander,
        'expense',
        'Debito debin id debin abc',
        '2026-11-02T12:00:00-03:00',
      );
      const cobro = await t.create(
        mp,
        'income',
        'Movimiento por transferencia bancaria',
        '2026-11-02T05:47:14-03:00',
      );
      await app.get(TransactionsApi).matchTransfers(t.userId, [cobro.id]);
      expect(await t.linked(debito.id)).toBe(true);
      expect(await t.linked(cobro.id)).toBe(true);
    });

    it('al crear a mano un movimiento sin cuenta destino, busca su otra pata', async () => {
      const t = await setup('autolink-manual', { transferMatchMode: 'auto' });
      const a = await t.account('A');
      const b = await t.account('B');
      const salida = await t.create(a, 'expense', 'Transferencia a B', '2026-11-08T12:00:00-03:00');
      const entrada = await t.create(
        b,
        'income',
        'Transferencia de A',
        '2026-11-08T12:00:00-03:00',
      );
      expect(await t.linked(salida.id)).toBe(true);
      expect(await t.linked(entrada.id)).toBe(true);
    });

    it('sugiere los pares, marca los ambiguos y no vuelve a proponer los descartados', async () => {
      const t = await setup('autolink-sugerencias', { transferMatchMode: 'suggest' });
      const a = await t.account('A');
      const b = await t.account('B');
      const salida = await t.create(
        a,
        'expense',
        'Debito debin x',
        '2026-11-02T12:00:00-03:00',
        '100',
      );
      const entrada = await t.create(
        b,
        'income',
        'Transferencia bancaria',
        '2026-11-02T05:00:00-03:00',
        '100',
      );
      // Un par claro y uno ambiguo (dos entradas de 300 para una salida).
      const salida2 = await t.create(
        a,
        'expense',
        'Transferencia',
        '2026-11-03T12:00:00-03:00',
        '300',
      );
      await t.create(b, 'income', 'Transferencia', '2026-11-03T09:00:00-03:00', '300');
      await t.create(b, 'income', 'Transferencia', '2026-11-03T10:00:00-03:00', '300');
      const list = async () =>
        (
          await request(app.getHttpServer())
            .get('/api/transactions/transfer-suggestions')
            .set(t.headers)
            .expect(200)
        ).body as { income: { id: string }; expense: { id: string }; ambiguous: boolean }[];

      const first = await list();
      expect(first).toHaveLength(3);
      expect(first.filter((p) => p.ambiguous)).toHaveLength(2);
      expect(first.filter((p) => p.expense.id === salida2.id).every((p) => p.ambiguous)).toBe(true);

      await request(app.getHttpServer())
        .post('/api/transactions/transfer-suggestions/dismiss')
        .set(t.headers)
        .send({ incomeId: entrada.id, expenseId: salida.id })
        .expect(204);
      expect(await list()).toHaveLength(2);

      await setSettings(t.headers, { transferMatchMode: 'off' });
      expect(await list()).toEqual([]);
    });

    it('vincula de una vez los pares claros y deja los probables', async () => {
      const t = await setup('autolink-masivo', { transferMatchMode: 'suggest' });
      const a = await t.account('A');
      const b = await t.account('B');
      const claro1 = await t.create(
        a,
        'expense',
        'Debito debin x',
        '2026-11-02T12:00:00-03:00',
        '100',
      );
      const claro2 = await t.create(
        b,
        'income',
        'Transferencia bancaria',
        '2026-11-02T05:00:00-03:00',
        '100',
      );
      const probable = await t.create(
        a,
        'expense',
        'Transferencia',
        '2026-11-03T12:00:00-03:00',
        '300',
      );
      await t.create(b, 'income', 'Transferencia', '2026-11-03T09:00:00-03:00', '300');
      await t.create(b, 'income', 'Transferencia', '2026-11-03T10:00:00-03:00', '300');
      const res = await request(app.getHttpServer())
        .post('/api/transactions/transfer-suggestions/link-clear')
        .set(t.headers)
        .expect(201);
      expect(res.body).toEqual({ linked: 1 });
      expect(await t.linked(claro1.id)).toBe(true);
      expect(await t.linked(claro2.id)).toBe(true);
      expect(await t.linked(probable.id)).toBe(false);
      await setSettings(t.headers, { transferMatchMode: 'off' });
      await request(app.getHttpServer())
        .post('/api/transactions/transfer-suggestions/link-clear')
        .set(t.headers)
        .expect(201, { linked: 0 });
    });

    it('no vincula solo cuando las patas se cruzan (2 y 2 del mismo monto)', async () => {
      const t = await setup('autolink-cruzado', { transferMatchMode: 'auto' });
      const a = await t.account('A');
      const b = await t.account('B');
      const salidas = [
        await t.create(a, 'expense', 'Transferencia enviada', '2026-11-30T12:00:00-03:00', '50000'),
        await t.create(a, 'expense', 'Envio de dinero', '2026-11-30T12:00:00-03:00', '50000'),
      ];
      const entradas = [
        await t.create(b, 'income', 'Transferencia recibida', '2026-11-30T01:07:00-03:00', '50000'),
        await t.create(b, 'income', 'Transferencia recibida', '2026-11-30T01:13:00-03:00', '50000'),
      ];
      await app.get(TransactionsApi).matchTransfers(
        t.userId,
        [...salidas, ...entradas].map((x) => x.id),
      );
      for (const x of [...salidas, ...entradas]) expect(await t.linked(x.id)).toBe(false);
    });

    it('en modo sugerir o apagado no vincula nada', async () => {
      // Un solo usuario: el registro tiene límite de 10 por minuto.
      const t = await setup('autolink-sin-vinculo', { transferMatchMode: 'suggest' });
      const a = await t.account('A');
      const b = await t.account('B');
      const salida = await t.create(a, 'expense', 'Transferencia', '2026-11-05T12:00:00-03:00');
      await t.create(b, 'income', 'Transferencia', '2026-11-05T12:00:00-03:00');
      for (const mode of ['suggest', 'off']) {
        await setSettings(t.headers, { transferMatchMode: mode });
        await app.get(TransactionsApi).matchTransfers(t.userId, [salida.id]);
        expect(await t.linked(salida.id)).toBe(false);
      }
    });

    it('respeta los días de diferencia y la opción de exigir descripción', async () => {
      const t = await setup('autolink-dias', { transferMatchMode: 'auto', transferMatchDays: 1 });
      const a = await t.account('A');
      const b = await t.account('B');
      const salida = await t.create(a, 'expense', 'Pago alquiler', '2026-11-05T12:00:00-03:00');
      const entrada = await t.create(b, 'income', 'Cobro', '2026-11-06T12:00:00-03:00');
      const api = app.get(TransactionsApi);
      // Con descripción exigida, "Pago alquiler" no es transferencia.
      await api.matchTransfers(t.userId, [salida.id]);
      expect(await t.linked(salida.id)).toBe(false);
      // Sin exigirla, un día de diferencia entra en la ventana.
      await setSettings(t.headers, { transferMatchDescription: false });
      await api.matchTransfers(t.userId, [salida.id]);
      expect(await t.linked(salida.id)).toBe(true);
      expect(await t.linked(entrada.id)).toBe(true);
    });
  });
});
