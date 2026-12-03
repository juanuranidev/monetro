import type { DashboardLayout } from '@monetro/shared';
import { describe, expect, it } from 'vitest';
import { migrateLayout } from './dashboard-layout.js';

const legacy = (cards: object[]) => cards as unknown as DashboardLayout;

describe('migrateLayout', () => {
  it('reemplaza by_category por gastos e ingresos, uno al lado del otro', () => {
    const out = migrateLayout(
      legacy([
        { cardKey: 'summary', x: 0, y: 0, w: 12, h: 8 },
        { cardKey: 'by_category', x: 0, y: 8, w: 6, h: 8 },
      ]),
    );
    expect(out).toEqual([
      { cardKey: 'summary', x: 0, y: 0, w: 12, h: 8 },
      { cardKey: 'expense_by_category', x: 0, y: 8, w: 6, h: 8 },
      { cardKey: 'income_by_category', x: 6, y: 8, w: 6, h: 8 },
    ]);
  });

  it('pone ingresos debajo si al lado no entra', () => {
    const out = migrateLayout(legacy([{ cardKey: 'by_category', x: 0, y: 0, w: 12, h: 8 }]));
    expect(out[1]).toEqual({ cardKey: 'income_by_category', x: 0, y: 8, w: 12, h: 8 });
  });

  it('conserva el estilo sin fondo de cada card', () => {
    const out = migrateLayout(
      legacy([
        { cardKey: 'cash_flow', x: 0, y: 0, w: 6, h: 6, bare: true },
        { cardKey: 'by_category', x: 6, y: 0, w: 6, h: 8, bare: true },
      ]),
    );
    expect(out.map((c) => c.bare)).toEqual([true, true, true]);
  });

  it('descarta claves que ya no existen y no repite cards', () => {
    const out = migrateLayout(
      legacy([
        { cardKey: 'gone', x: 0, y: 0, w: 6, h: 4 },
        { cardKey: 'expense_by_category', x: 0, y: 0, w: 6, h: 8 },
        { cardKey: 'by_category', x: 6, y: 0, w: 6, h: 8 },
      ]),
    );
    expect(out.map((c) => c.cardKey)).toEqual(['expense_by_category', 'income_by_category']);
  });
});
