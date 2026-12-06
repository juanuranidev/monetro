import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../../app.module.js';
import { setupApp } from '../../app.setup.js';

// Integración contra el Postgres de docker compose. Archivos inventados (ver fixtures/generar.py).
const fixture = (name: string) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url)));
const PDF = fixture('resumen-cuenta-inventado.pdf');
const XLSX_FILE = fixture('movimientos-cuenta-inventado.xlsx');
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

describe('importación de cuenta desde archivos de Santander', () => {
  let app: INestApplication;

  const signUp = async (tag: string) => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/register')
      .send({ name: tag, email: `${tag}-${Date.now()}@monetro.test`, password: 'clave-segura-123' })
      .expect(201);
    return { Authorization: `Bearer ${res.body.accessToken}` };
  };

  /** Sube el resumen y, opcionalmente, el Excel. */
  const upload = (
    headers: { Authorization: string },
    url: string,
    files: {
      statement?: { buf: Buffer; name: string; type: string };
      movements?: { buf: Buffer; name: string; type: string };
    },
    fields: Record<string, string> = {},
  ) => {
    // Sin período explícito, las pruebas de la importación completa usan "todo lo que haya".
    const withRange = { range: '{"mode":"all"}', ...fields };
    let req = request(app.getHttpServer()).post(url).set(headers);
    if (files.statement)
      req = req.attach('statement', files.statement.buf, {
        filename: files.statement.name,
        contentType: files.statement.type,
      });
    if (files.movements)
      req = req.attach('movements', files.movements.buf, {
        filename: files.movements.name,
        contentType: files.movements.type,
      });
    for (const [k, v] of Object.entries(withRange)) req = req.field(k, v);
    return req;
  };
  const statement = { buf: PDF, name: 'resumen.pdf', type: 'application/pdf' };
  const movements = { buf: XLSX_FILE, name: 'movimientos.xlsx', type: XLSX };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    setupApp(app);
    await app.init();
  });
  afterAll(() => app.close());

  it('vista previa: muestra cuenta, movimientos, plazo fijo y saldos, sin crear nada', async () => {
    const auth = await signUp('preview');
    const res = await upload(auth, '/api/account-import/preview', { statement, movements }).expect(
      200,
    );
    expect(res.body.account).toMatchObject({
      name: 'Santander',
      existingId: null,
      bankBalance: '1234567.8900',
      initialBalance: '2233367.3900',
      finalBalance: '1234567.8900',
    });
    // La constitución del plazo fijo en el Excel no se duplica: la crea la tabla de plazos.
    expect(res.body.counts).toEqual({
      movementsToCreate: 2,
      movementsSkipped: 1,
      fixedDepositsToCreate: 1,
      fixedDepositsSkipped: 0,
      outOfRange: 0,
    });
    const accounts = await request(app.getHttpServer()).get('/api/accounts').set(auth).expect(200);
    expect(accounts.body).toEqual([]);
  });

  it('período: un mes vacío no crea nada, el mes del archivo trae lo mismo que todo, y un período vacío falla', async () => {
    const auth = await signUp('periodos');
    // Octubre: no hay movimientos del Excel en ese mes; el consumo de la tarjeta del 31/10 queda afuera.
    const vacio = await upload(
      auth,
      '/api/account-import/preview',
      { statement, movements },
      {
        range: '{"mode":"month","month":"2026-10"}',
      },
    ).expect(200);
    expect(vacio.body.range).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(vacio.body.counts.movementsToCreate).toBe(0);
    expect(vacio.body.counts.fixedDepositsToCreate).toBe(0);
    expect(vacio.body.counts.outOfRange).toBeGreaterThan(0);

    // Noviembre: el Excel es de ese mes. Sale igual que "todo", salvo consumos de otros meses de la tarjeta
    // (cuota de julio y consumo del 31/10), que quedan afuera.
    const nov = await upload(
      auth,
      '/api/account-import/preview',
      { statement, movements },
      {
        range: '{"mode":"month","month":"2026-11"}',
      },
    ).expect(200);
    expect(nov.body.counts).toMatchObject({
      movementsToCreate: 2,
      fixedDepositsToCreate: 1,
      outOfRange: 2,
    });

    // Desde después de hasta: error y no crea nada.
    await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      {
        range: '{"mode":"range","from":"2026-11-30","to":"2026-11-01"}',
      },
    ).expect(400);
    const accounts = await request(app.getHttpServer()).get('/api/accounts').set(auth).expect(200);
    expect(accounts.body).toEqual([]);
  });

  it('importa solo los movimientos elegidos', async () => {
    const auth = await signUp('elegidos');
    const res = await upload(
      auth,
      '/api/account-import/apply',
      { statement, movements },
      { status: 'confirmed', selected: '[0]' },
    ).expect(200);
    expect(res.body).toMatchObject({ accountCreated: true, movementsCreated: 1 });
  });

  it('no deja elegir una cuenta de otro banco', async () => {
    const auth = await signUp('otro-banco');
    const created = await request(app.getHttpServer())
      .post('/api/accounts')
      .set(auth)
      .send({ name: 'Efectivo', currency: 'ARS', initialBalance: '0' })
      .expect(201);
    await upload(
      auth,
      '/api/account-import/preview',
      { statement, movements },
      { targetAccountId: created.body.id },
    ).expect(400);
  });

  it('un archivo que no es un PDF o un Excel no crea nada', async () => {
    const auth = await signUp('invalido');
    await upload(auth, '/api/account-import/preview', {
      statement: { buf: Buffer.from('hola'), name: 'resumen.txt', type: 'text/plain' },
    }).expect(400);
    await upload(auth, '/api/account-import/apply', {
      statement,
      movements: { buf: Buffer.from('hola'), name: 'movimientos.csv', type: 'text/csv' },
    }).expect(400);
    const accounts = await request(app.getHttpServer()).get('/api/accounts').set(auth).expect(200);
    expect(accounts.body).toEqual([]);
  });
});
