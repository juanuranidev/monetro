import { describe, expect, it } from 'vitest';
import type { StatementLine } from '@monetro/shared';
import { type ExistingCardTx, planStatement } from './plan.js';

const line = (over: Partial<StatementLine>): StatementLine => ({
  type: 'expense',
  amount: '100.00',
  currency: 'ARS',
  description: 'Comercio',
  occurredAt: '2026-10-16',
  ...over,
});

const tx = (over: Partial<ExistingCardTx>): ExistingCardTx => ({
  id: 'tx-1',
  type: 'expense',
  amount: '100.00',
  currency: 'ARS',
  description: 'Comercio',
  day: '2026-10-16',
  status: 'confirmed',
  ...over,
});

const CLOSING = '2026-11-15';

describe('planStatement', () => {
  it('deja igual lo que ya coincide en monto, fecha y texto', () => {
    const ops = planStatement([line({})], [tx({})], CLOSING);
    expect(ops).toEqual([
      {
        kind: 'keep',
        line: line({}),
        transactionId: 'tx-1',
        current: { description: 'Comercio', amount: '100.00', currency: 'ARS', day: '2026-10-16' },
        changes: [],
        alreadyPending: false,
      },
    ]);
  });

  it('agrega los consumos del resumen que Monetro no tiene', () => {
    const ops = planStatement([line({ description: 'Nuevo' })], [], CLOSING);
    expect(ops).toEqual([
      {
        kind: 'add',
        line: line({ description: 'Nuevo' }),
        transactionId: null,
        current: null,
        changes: [],
        alreadyPending: false,
      },
    ]);
  });

  it('corrige el monto cuando el texto y el día coinciden', () => {
    const ops = planStatement([line({ amount: '120.00' })], [tx({ amount: '100.00' })], CLOSING);
    expect(ops[0]).toMatchObject({ kind: 'update', transactionId: 'tx-1', changes: ['monto'] });
  });

  it('corrige la fecha cuando el texto y el monto coinciden', () => {
    const ops = planStatement([line({ occurredAt: '2026-10-18' })], [tx({})], CLOSING);
    expect(ops[0]).toMatchObject({ kind: 'update', changes: ['fecha'] });
  });

  it('marca como faltante lo que está en el período y el resumen no trae, sin tocarlo', () => {
    const ops = planStatement(
      [line({})],
      [tx({}), tx({ id: 'fantasma', description: 'Otro', day: '2026-11-01' })],
      CLOSING,
    );
    expect(ops.filter((o) => o.kind === 'missing')).toEqual([
      {
        kind: 'missing',
        line: null,
        transactionId: 'fantasma',
        current: { description: 'Otro', amount: '100.00', currency: 'ARS', day: '2026-11-01' },
        changes: [],
        alreadyPending: false,
      },
    ]);
  });

  it('no mira movimientos anteriores al primer consumo ni posteriores al cierre', () => {
    const ops = planStatement(
      [line({ occurredAt: '2026-10-16' })],
      [
        tx({ id: 'viejo', day: '2026-09-01', description: 'Viejo' }),
        tx({ id: 'nuevo', day: '2026-11-20', description: 'Nuevo' }),
      ],
      CLOSING,
    );
    expect(ops.map((o) => o.kind)).toEqual(['add']);
  });

  it('marca como confirmado lo que estaba pendiente y el resumen confirma', () => {
    const ops = planStatement([line({})], [tx({ status: 'pending_review' })], CLOSING);
    expect(ops[0]).toMatchObject({ kind: 'update', changes: ['estado'] });
  });

  it('no empareja dos veces el mismo movimiento', () => {
    const ops = planStatement([line({}), line({})], [tx({})], CLOSING);
    expect(ops.map((o) => o.kind).sort()).toEqual(['add', 'keep']);
  });

  it('no empareja un ingreso con un gasto de igual monto', () => {
    const ops = planStatement([line({ type: 'income' })], [tx({ type: 'expense' })], CLOSING);
    expect(ops.map((o) => o.kind)).toEqual(['add', 'missing']);
  });
});
