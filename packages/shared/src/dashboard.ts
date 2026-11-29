import { z } from 'zod';
import { type Currency, currencySchema } from './catalogs.js';

/** Grilla de 12 columnas; `h` en filas de la grilla. */
export const DASHBOARD_COLS = 12;

export const DASHBOARD_GROUPS = {
  summary: 'Resumen',
  flow: 'Flujo',
  activity: 'Movimientos',
  analysis: 'Análisis',
} as const;
export type DashboardGroup = keyof typeof DASHBOARD_GROUPS;

/** Catálogo de cards: textos visibles, grupo del diálogo "Agregar" y tamaño por defecto y mínimo. */
export const DASHBOARD_CARDS = {
  summary: {
    group: 'summary',
    title: 'Ingresos, gastos y neto',
    description: 'Los tres totales del período y su acumulado contra el período anterior.',
    w: 12,
    h: 8,
    minW: 6,
    minH: 6,
  },
  income_pro: {
    group: 'summary',
    title: 'Ingresos Pro',
    description: 'Total, promedio por día, barras diarias y de dónde vienen.',
    w: 6,
    h: 7,
    minW: 4,
    minH: 6,
  },
  expense_pro: {
    group: 'summary',
    title: 'Gastos Pro',
    description: 'Total, promedio por día, barras diarias y en qué se van.',
    w: 6,
    h: 7,
    minW: 4,
    minH: 6,
  },
  cash_flow: {
    group: 'flow',
    title: 'Flujo de efectivo',
    description: 'Lo que entra y lo que sale en cada tramo del período.',
    w: 8,
    h: 7,
    minW: 4,
    minH: 5,
  },
  balance_history: {
    group: 'flow',
    title: 'Balance histórico',
    description: 'Saldo total de tus cuentas día a día.',
    w: 4,
    h: 7,
    minW: 3,
    minH: 5,
  },
  recent_transactions: {
    group: 'activity',
    title: 'Transacciones recientes',
    description: 'Los últimos movimientos del período.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  pending_review: {
    group: 'activity',
    title: 'Pendientes de revisar',
    description: 'Movimientos importados que esperan tu confirmación.',
    w: 6,
    h: 8,
    minW: 3,
    minH: 4,
  },
  by_category: {
    group: 'analysis',
    title: 'Gastos e ingresos por categoría',
    description: 'Ranking de categorías con su parte del total.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  activity_heatmap: {
    group: 'analysis',
    title: 'Actividad',
    description: 'Cuánto gastaste cada día, como un calendario.',
    w: 6,
    h: 6,
    minW: 4,
    minH: 4,
  },
  cards_vs_limit: {
    group: 'analysis',
    title: 'Consumo por tarjeta vs. límite',
    description: 'Lo consumido con cada tarjeta contra su límite.',
    w: 6,
    h: 6,
    minW: 3,
    minH: 4,
  },
} as const satisfies Record<
  string,
  {
    group: DashboardGroup;
    title: string;
    description: string;
    w: number;
    h: number;
    minW: number;
    minH: number;
  }
>;

export type DashboardCardKey = keyof typeof DASHBOARD_CARDS;
export const DASHBOARD_CARD_KEYS = Object.keys(DASHBOARD_CARDS) as [
  DashboardCardKey,
  ...DashboardCardKey[],
];

const cell = z.number().int().min(0).max(1000);
export const dashboardLayoutSchema = z
  .array(
    z.object({
      cardKey: z.enum(DASHBOARD_CARD_KEYS),
      x: cell.max(DASHBOARD_COLS - 1),
      y: cell,
      w: z.number().int().min(1).max(DASHBOARD_COLS),
      h: z.number().int().min(1).max(40),
    }),
  )
  .max(DASHBOARD_CARD_KEYS.length)
  .refine((cards) => new Set(cards.map((c) => c.cardKey)).size === cards.length, {
    message: 'Cada card puede estar una sola vez',
  });
export type DashboardLayout = z.infer<typeof dashboardLayoutSchema>;
export type DashboardCardLayout = DashboardLayout[number];

/** Lo que ve quien todavía no ordenó su dashboard (y lo que deja "Restablecer"). */
export const DEFAULT_DASHBOARD_LAYOUT: DashboardLayout = [
  { cardKey: 'summary', x: 0, y: 0, w: 12, h: 8 },
  { cardKey: 'cash_flow', x: 0, y: 8, w: 8, h: 7 },
  { cardKey: 'pending_review', x: 8, y: 8, w: 4, h: 7 },
  { cardKey: 'by_category', x: 0, y: 15, w: 6, h: 8 },
  { cardKey: 'recent_transactions', x: 6, y: 15, w: 6, h: 8 },
  { cardKey: 'balance_history', x: 0, y: 23, w: 6, h: 6 },
  { cardKey: 'cards_vs_limit', x: 6, y: 23, w: 6, h: 6 },
  { cardKey: 'activity_heatmap', x: 0, y: 29, w: 12, h: 6 },
];

// --- Datos del dashboard (GET /reporting/dashboard)

const dateSchema = z.iso.date();
export const dashboardQuerySchema = z
  .object({
    currency: currencySchema,
    from: dateSchema,
    to: dateSchema,
  })
  .refine((q) => q.from <= q.to, { message: 'El rango está al revés', path: ['to'] });
export type DashboardQuery = z.infer<typeof dashboardQuerySchema>;

export interface DollarRate {
  buy: string;
  sell: string;
  /** Cuándo la publicó la fuente. */
  publishedAt: string;
}

export type DashboardDay = {
  date: string;
  income: string;
  expense: string;
  count: number;
};

/**
 * Todo convertido a `currency` con la cotización actual (`rate.sell`). Si no hay cotización,
 * solo cuenta lo que ya está en esa moneda (`converted: false`).
 */
export interface DashboardData {
  currency: Currency;
  rate: DollarRate | null;
  converted: boolean;
  /** Período pedido; `until` es hasta dónde hay datos reales (hoy si el período sigue abierto). */
  from: string;
  to: string;
  until: string;
  /** Mismo tramo, corrido tantos meses como abarca el período. */
  prevFrom: string;
  prevUntil: string;
  totals: {
    income: string;
    expense: string;
    count: number;
    prevIncome: string;
    prevExpense: string;
  };
  days: DashboardDay[];
  prevDays: DashboardDay[];
  categories: {
    categoryId: string | null;
    type: 'income' | 'expense';
    amount: string;
    count: number;
  }[];
  /** Saldo total de las cuentas al cierre de cada día del período. */
  balances: { date: string; balance: string }[];
  cards: { creditCardId: string; spent: string; limit: string | null }[];
}
