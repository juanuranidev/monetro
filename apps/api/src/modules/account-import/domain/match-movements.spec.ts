import { describe, expect, it } from 'vitest';
import { type ExistingMovement, matchMovements } from './match-movements.js';

// Datos inventados.
const ex = (over: Partial<ExistingMovement> & { id: string }): ExistingMovement => ({
  day: '2026-11-03',
  type: 'expense',
  amount: '1000.0000',
  description: 'COMPRA INVENTADA',
  ...over,
});
const row = (over: {
  date?: string;
  description?: string;
  type?: 'income' | 'expense';
  amount?: string;
}) => ({
  date: over.date ?? '2026-11-03',
  description: over.description ?? 'COMPRA INVENTADA',
  type: over.type ?? ('expense' as const),
  amount: over.amount ?? '1000.0000',
});

describe('matchMovements', () => {
  it('igual: mismo día, tipo, monto y descripción sin importar mayúsculas ni tildes', () => {
    const [m] = matchMovements([row({ description: 'compra inventada' })], [ex({ id: 'a' })]);
    expect(m).toMatchObject({ status: 'identical', existing: { id: 'a' }, changes: [] });
  });

  it('faltante: no hay nada ese día con el mismo monto ni descripción', () => {
    const [m] = matchMovements(
      [row({ amount: '50.0000', description: 'OTRA' })],
      [ex({ id: 'a' })],
    );
    expect(m).toMatchObject({ status: 'create', existing: null, ambiguous: false });
  });

  it('faltante: el mismo movimiento en otro día no se empareja', () => {
    const [m] = matchMovements([row({ date: '2026-11-04' })], [ex({ id: 'a' })]);
    expect(m!.status).toBe('create');
  });

  it('modificado por monto: mismo día y descripción distinta, el monto coincide', () => {
    const [m] = matchMovements([row({ description: 'COMPRA NUEVA' })], [ex({ id: 'a' })]);
    expect(m).toMatchObject({
      status: 'modified',
      existing: { id: 'a' },
      changes: ['description'],
    });
  });

  it('modificado por descripción: mismo día y descripción, el monto cambió', () => {
    const [m] = matchMovements([row({ amount: '1200.0000' })], [ex({ id: 'a' })]);
    expect(m).toMatchObject({ status: 'modified', existing: { id: 'a' }, changes: ['amount'] });
  });

  it('modificado con cambio de tipo: el signo del Excel manda', () => {
    const [m] = matchMovements([row({ type: 'income' })], [ex({ id: 'a' })]);
    expect(m).toMatchObject({ status: 'modified', changes: ['type'] });
  });

  it('ambiguo: dos existentes con el mismo monto ese día se tratan como faltante', () => {
    const [m] = matchMovements(
      [row({ description: 'OTRA' })],
      [ex({ id: 'a' }), ex({ id: 'b', description: 'DISTINTA' })],
    );
    expect(m).toMatchObject({ status: 'create', ambiguous: true });
  });

  it('cada existente cubre un solo movimiento del Excel', () => {
    const out = matchMovements([row({}), row({})], [ex({ id: 'a' })]);
    expect(out.map((m) => m.status)).toEqual(['identical', 'create']);
  });
});
