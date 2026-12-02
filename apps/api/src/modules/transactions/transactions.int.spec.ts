import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose (DATABASE_URL de .env).
describe('cuentas, categorías y movimientos', () => {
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
  const as = (headers: { Authorization: string }) => ({
    get: (url: string) => request(app.getHttpServer()).get(url).set(headers),
    post: (url: string, body: object) =>
      request(app.getHttpServer()).post(url).set(headers).send(body),
    patch: (url: string, body: object) =>
      request(app.getHttpServer()).patch(url).set(headers).send(body),
    delete: (url: string) => request(app.getHttpServer()).delete(url).set(headers),
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
    auth = await signUp('dueno');
    otherAuth = await signUp('otro');
  });
  afterAll(() => app.close());

  it('confirma varios pendientes de una vez, saltea los confirmados y los ajenos', async () => {
    // Usuario propio: no altera los movimientos que cuentan los otros tests.
    const api = as(await signUp('pendientes'));
    const account = (
      await api
        .post('/api/accounts', { name: 'Pendientes', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body;
    const base = {
      type: 'expense',
      amount: '10',
      currency: 'ARS',
      description: 'Compra',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
    };
    const a = (await api.post('/api/transactions', base).expect(201)).body;
    const b = (await api.post('/api/transactions', base).expect(201)).body;
    const c = (await api.post('/api/transactions', base).expect(201)).body;
    await api.patch(`/api/transactions/${a.id}`, { status: 'pending_review' }).expect(200);
    await api.patch(`/api/transactions/${b.id}`, { status: 'pending_review' }).expect(200);

    // Un movimiento ajeno no se toca.
    const ajeno = await as(otherAuth)
      .post('/api/transactions/confirm-pending', { ids: [a.id] })
      .expect(200);
    expect(ajeno.body).toEqual({ confirmed: 0 });

    const res = await api
      .post('/api/transactions/confirm-pending', { ids: [a.id, b.id, c.id] })
      .expect(200);
    expect(res.body).toEqual({ confirmed: 2 });
    const list = (await api.get(`/api/transactions?accountId=${account.id}`).expect(200)).body;
    expect(list.items.every((t: { status: string }) => t.status === 'confirmed')).toBe(true);
  });

  it('asigna o quita la categoría de varios movimientos a la vez', async () => {
    const api = as(await signUp('categorias-masivo'));
    const account = (
      await api
        .post('/api/accounts', { name: 'Masivo', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body;
    const base = {
      type: 'expense',
      amount: '10',
      currency: 'ARS',
      description: 'Compra',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
    };
    const a = (await api.post('/api/transactions', base).expect(201)).body;
    const b = (await api.post('/api/transactions', base).expect(201)).body;
    const [category] = (await api.get('/api/categories')).body;

    const set = await api
      .post('/api/transactions/set-category', { ids: [a.id, b.id], categoryId: category.id })
      .expect(200);
    expect(set.body).toEqual({ updated: 2 });
    const list = (await api.get(`/api/transactions?accountId=${account.id}`).expect(200)).body;
    expect(list.items.every((t: { categoryId: string }) => t.categoryId === category.id)).toBe(
      true,
    );

    await api.post('/api/transactions/set-category', { ids: [a.id], categoryId: null }).expect(200);
    const after = (await api.get(`/api/transactions?accountId=${account.id}`).expect(200)).body;
    expect(after.items.find((t: { id: string }) => t.id === a.id).categoryId).toBeNull();

    // Una categoría de otro usuario no se puede asignar.
    const foreign = (await as(otherAuth).get('/api/categories')).body[0];
    await api
      .post('/api/transactions/set-category', { ids: [a.id], categoryId: foreign.id })
      .expect((res) => expect(res.status).toBeGreaterThanOrEqual(400));
  });

  it('excluye o incluye varios movimientos en estadísticas a la vez', async () => {
    const api = as(await signUp('estadisticas-masivo'));
    const account = (
      await api
        .post('/api/accounts', { name: 'Estadísticas', currency: 'ARS', initialBalance: '0' })
        .expect(201)
    ).body;
    const base = {
      type: 'expense',
      amount: '10',
      currency: 'ARS',
      description: 'Compra',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
    };
    const a = (await api.post('/api/transactions', base).expect(201)).body;
    const b = (await api.post('/api/transactions', base).expect(201)).body;
    const flags = async () =>
      (await api.get(`/api/transactions?accountId=${account.id}`).expect(200)).body.items.map(
        (t: { excludeFromStats: boolean }) => t.excludeFromStats,
      );

    const out = await api
      .post('/api/transactions/set-stats', { ids: [a.id, b.id], excludeFromStats: true })
      .expect(200);
    expect(out.body).toEqual({ updated: 2 });
    expect(await flags()).toEqual([true, true]);

    await api
      .post('/api/transactions/set-stats', { ids: [a.id], excludeFromStats: false })
      .expect(200);
    expect((await flags()).sort()).toEqual([false, true]);
  });

  it('cada usuario arranca con sus categorías y no repite nombres', async () => {
    const { body } = await as(auth).get('/api/categories').expect(200);
    expect(body.map((c: { name: string }) => c.name)).toContain('Supermercado');
    const dup = await as(auth).post('/api/categories', { name: 'supermercado' }).expect(409);
    expect(dup.body.error.code).toBe('NAME_TAKEN');
    // Renombrar no le pisa el emoji.
    const super_ = body.find((c: { name: string }) => c.name === 'Supermercado');
    const renamed = (
      await as(auth).patch(`/api/categories/${super_.id}`, { name: 'Súper' }).expect(200)
    ).body;
    expect(renamed).toMatchObject({ name: 'Súper', emoji: '🛒' });
  });

  it('crea cuentas, tarjetas y movimientos, y calcula el saldo', async () => {
    const api = as(auth);
    const account = (
      await api
        .post('/api/accounts', { name: 'Santander', currency: 'ARS', initialBalance: '1000' })
        .expect(201)
    ).body;
    const card = (
      await api
        .post('/api/credit-cards', {
          accountId: account.id,
          name: 'Visa',
          brand: 'visa',
          level: 'gold',
          limit: '500000',
        })
        .expect(201)
    ).body;
    const [category] = (await api.get('/api/categories')).body;
    const tx = {
      type: 'expense',
      amount: '250.5',
      currency: 'ARS',
      description: 'Super',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
    };

    // Sin tarjeta, la moneda tiene que ser la de la cuenta.
    const mismatch = await api.post('/api/transactions', { ...tx, currency: 'USD' }).expect(422);
    expect(mismatch.body.error.code).toBe('CURRENCY_MISMATCH');

    const expense = (
      await api.post('/api/transactions', { ...tx, categoryId: category.id }).expect(201)
    ).body;
    expect(expense).toMatchObject({ amount: '250.5000', status: 'confirmed', source: 'manual' });
    await api.post('/api/transactions', { ...tx, type: 'income', amount: '100' }).expect(201);
    // Con tarjeta: dólares permitidos y no mueve el saldo de la cuenta.
    await api
      .post('/api/transactions', { ...tx, currency: 'USD', amount: '20', creditCardId: card.id })
      .expect(201);

    const balance = async () =>
      (await api.get('/api/reporting/account-balances')).body.find(
        (b: { accountId: string }) => b.accountId === account.id,
      ).balance;
    expect(Number(await balance())).toBe(849.5);

    // Un PATCH parcial no pisa los demás campos.
    const edited = (
      await api.patch(`/api/transactions/${expense.id}`, { description: 'Coto' }).expect(200)
    ).body;
    expect(edited).toMatchObject({
      description: 'Coto',
      amount: '250.5000',
      categoryId: category.id,
    });
    const accountEdited = (
      await api.patch(`/api/accounts/${account.id}`, { name: 'Santander ARS' }).expect(200)
    ).body;
    expect(accountEdited.initialBalance).toBe('1000.0000');

    await api.delete(`/api/transactions/${expense.id}`).expect(204);
    expect(Number(await balance())).toBe(1100);
    const list = (await api.get('/api/transactions?from=2026-11-01T00:00:00-03:00').expect(200))
      .body;
    expect(list.items).toHaveLength(2);
    expect(list.total).toBe(2);

    // Otro usuario no ve ni puede usar lo ajeno.
    const other = as(otherAuth);
    expect((await other.get('/api/accounts')).body).toEqual([]);
    expect((await other.get('/api/transactions')).body.items).toEqual([]);
    await other.post('/api/transactions', tx).expect(404);
    await other.patch(`/api/accounts/${account.id}`, { name: 'x' }).expect(404);
    await other.delete(`/api/credit-cards/${card.id}`).expect(404);

    // Borrar la cuenta borra sus tarjetas.
    await api.delete(`/api/accounts/${account.id}`).expect(204);
    expect((await api.get('/api/credit-cards')).body).toEqual([]);
    await api.post('/api/transactions', tx).expect(404);
  });

  it('un CBU identifica una sola cuenta por usuario', async () => {
    const api = as(auth);
    const cbu = '1234123412341234123412';
    const a = (await api.post('/api/accounts', { name: 'CBU A', currency: 'ARS', cbu }).expect(201))
      .body;
    expect(a.cbu).toBe(cbu);
    await api.post('/api/accounts', { name: 'CBU repetido', currency: 'ARS', cbu }).expect(409);
    await api.post('/api/accounts', { name: 'CBU corto', currency: 'ARS', cbu: '123' }).expect(400);
    // Otro usuario puede tener el mismo CBU.
    await as(otherAuth).post('/api/accounts', { name: 'Ajena', currency: 'ARS', cbu }).expect(201);
    await api.delete(`/api/accounts/${a.id}`).expect(204);
  });

  it('una transferencia a otra cuenta propia mueve los dos saldos y no cuenta en estadísticas', async () => {
    // Usuario nuevo: los totales del listado solo miran sus movimientos.
    const api = as(await signUp('transferencias'));
    const origin = (
      await api
        .post('/api/accounts', {
          name: 'Origen',
          currency: 'ARS',
          initialBalance: '1000',
          cbu: '5555555555555555555555',
        })
        .expect(201)
    ).body;
    const target = (
      await api
        .post('/api/accounts', {
          name: 'Destino',
          currency: 'ARS',
          cbu: '6666666666666666666666',
        })
        .expect(201)
    ).body;
    const base = {
      type: 'expense',
      amount: '300',
      currency: 'ARS',
      description: 'Transferencia enviada',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: origin.id,
    };

    const sent = (
      await api.post('/api/transactions', { ...base, destinationCbu: target.cbu }).expect(201)
    ).body;
    expect(sent).toMatchObject({ type: 'expense', excludeFromStats: true });

    const balance = async (id: string) =>
      Number(
        (await api.get('/api/reporting/account-balances')).body.find(
          (b: { accountId: string }) => b.accountId === id,
        ).balance,
      );
    expect(await balance(origin.id)).toBe(700);
    expect(await balance(target.id)).toBe(300);

    // La pata destino: ingreso en la cuenta destino, excluida de estadísticas.
    const inTarget = (await api.get(`/api/transactions?accountId=${target.id}`)).body.items;
    expect(inTarget).toEqual([
      expect.objectContaining({ type: 'income', amount: '300.0000', excludeFromStats: true }),
    ]);

    // Ni las transferencias suman en los totales del listado.
    const totals = (await api.get('/api/transactions')).body.totals;
    for (const t of totals) {
      expect(Number(t.income)).toBe(0);
      expect(Number(t.expense)).toBe(0);
    }

    // Un CBU que no es de ninguna cuenta propia es un gasto normal.
    const outside = (
      await api
        .post('/api/transactions', { ...base, destinationCbu: '7777777777777777777777' })
        .expect(201)
    ).body;
    expect(outside.excludeFromStats).toBe(false);
    const [ars] = (await api.get('/api/transactions')).body.totals;
    expect(ars).toMatchObject({ currency: 'ARS' });
    expect(Number(ars.expense)).toBe(300);
    expect(Number(ars.income)).toBe(0);

    await api.delete(`/api/transactions/${sent.id}`).expect(204);
    await api.delete(`/api/transactions/${outside.id}`).expect(204);
  });

  it('nivela el saldo con el del banco, hacia arriba y hacia abajo', async () => {
    const api = as(auth);
    const account = (
      await api
        .post('/api/accounts', { name: 'Nivelar', currency: 'ARS', initialBalance: '1000' })
        .expect(201)
    ).body;
    const balance = async () =>
      Number(
        (await api.get('/api/reporting/account-balances')).body.find(
          (b: { accountId: string }) => b.accountId === account.id,
        ).balance,
      );
    const adjust = (bankBalance: string, currency = 'ARS') =>
      api.post(`/api/transactions/adjust-balance/${account.id}`, { bankBalance, currency });
    await api.post('/api/transactions', {
      type: 'expense',
      amount: '200',
      currency: 'ARS',
      description: 'Compra',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
      excludeFromStats: false,
    });
    // Un consumo con tarjeta no mueve el saldo: la nivelación lo ignora.
    const card = (
      await api
        .post('/api/credit-cards', {
          accountId: account.id,
          name: 'Visa nivelar',
          brand: 'visa',
          level: 'gold',
          limit: '500000',
        })
        .expect(201)
    ).body;
    await api.post('/api/transactions', {
      type: 'expense',
      amount: '300',
      currency: 'ARS',
      description: 'Consumo tarjeta',
      occurredAt: '2026-11-20T12:00:00-03:00',
      accountId: account.id,
      creditCardId: card.id,
    });
    expect(await balance()).toBe(800);

    // Monetro arriba del banco: egreso por la diferencia, excluido de estadísticas.
    const down = (await adjust('750').expect(200)).body;
    expect(down).toMatchObject({ difference: '-50.0000' });
    expect(down.transaction).toMatchObject({
      type: 'expense',
      amount: '50.0000',
      source: 'adjustment',
      status: 'confirmed',
      excludeFromStats: true,
      categoryId: null,
    });
    expect(await balance()).toBe(750);

    // Monetro abajo del banco: ingreso por la diferencia.
    const up = (await adjust('900').expect(200)).body;
    expect(up).toMatchObject({ difference: '150.0000', transaction: { type: 'income' } });
    expect(await balance()).toBe(900);

    // Ya coincide: no crea nada.
    const same = (await adjust('900').expect(200)).body;
    expect(same).toEqual({ difference: '0.0000', transaction: null });
    expect(await balance()).toBe(900);

    // Otra moneda que la de la cuenta: no se nivela.
    expect((await adjust('900', 'USD')).body.error.code).toBe('CURRENCY_MISMATCH');

    // Descubierto: el banco puede informar un saldo negativo, y la cuenta queda igual.
    const overdraft = (await adjust('-100').expect(200)).body;
    expect(overdraft).toMatchObject({
      difference: '-1000.0000',
      transaction: { type: 'expense', amount: '1000.0000', source: 'adjustment' },
    });
    expect(await balance()).toBe(-100);

    // Un saldo que no es un número: rechazado.
    await adjust('abc').expect(400);

    // Los ajustes no cuentan en las estadísticas.
    // Sin tarjeta: solo la compra de 200 (los ajustes de 50 y 150 quedan fuera de los totales).
    const totals = (await api.get(`/api/transactions?accountId=${account.id}&card=none`)).body
      .totals;
    expect(totals).toHaveLength(1);
    expect(Number(totals[0].income)).toBe(0);
    expect(Number(totals[0].expense)).toBe(200);
  });
});
