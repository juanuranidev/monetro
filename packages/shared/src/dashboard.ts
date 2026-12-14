import { z } from 'zod';
import { type Currency, currencySchema } from './catalogs.js';

/** Grilla de 12 columnas; `h` en filas de la grilla. */
export const DASHBOARD_COLS = 12;
/** Alto máximo de una card en filas: más que esto no aporta y la grilla lo corta al redimensionar. */
export const DASHBOARD_MAX_H = 12;

export const DASHBOARD_GROUPS = {
  summary: 'Resumen',
  flow: 'Flujo',
  activity: 'Movimientos',
  analysis: 'Análisis',
  annual: 'Anual',
  fixed: 'Plazos fijos',
} as const;
export type DashboardGroup = keyof typeof DASHBOARD_GROUPS;

/** Catálogo de cards: textos visibles, grupo del diálogo "Agregar" y tamaño por defecto y mínimo. */
export const DASHBOARD_CARDS = {
  fixed_deposits_total: {
    group: 'fixed',
    title: 'Plazos fijos',
    description:
      'Lo que valen hoy tus plazos fijos vigentes y vencidos sin cobrar, y cuánto interés llevan.',
    w: 6,
    h: 3,
    minW: 4,
    minH: 3,
  },
  fixed_deposits_upcoming: {
    group: 'fixed',
    title: 'Próximos vencimientos',
    description:
      'Los plazos fijos que vencen primero, con cuántos días faltan y su valor al vencimiento.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 6,
  },
  fixed_deposits_by_bank: {
    group: 'fixed',
    title: 'Plazos fijos por banco',
    description: 'Cuánto vale cada banco en plazos fijos, en la moneda del dashboard.',
    w: 6,
    h: 7,
    minW: 4,
    minH: 5,
  },
  income_only: {
    group: 'summary',
    title: 'Ingresos',
    description:
      'Curva de ingresos día a día del período, con el total contra el período anterior.',
    w: 6,
    h: 6,
    minW: 3,
    minH: 4,
  },
  expense_only: {
    group: 'summary',
    title: 'Gastos',
    description: 'Curva de gastos día a día del período, con el total contra el período anterior.',
    w: 6,
    h: 6,
    minW: 3,
    minH: 4,
  },
  income_total: {
    group: 'summary',
    title: 'Ingresos del período',
    description: 'Solo el número de ingresos del período, contra el período anterior. Sin gráfico.',
    w: 3,
    h: 2,
    minW: 2,
    minH: 2,
    maxH: 2,
  },
  expense_total: {
    group: 'summary',
    title: 'Gastos del período',
    description: 'Solo el número de gastos del período, contra el período anterior. Sin gráfico.',
    w: 3,
    h: 2,
    minW: 2,
    minH: 2,
    maxH: 2,
  },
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
    title: 'Evolución del capital total',
    description: 'Saldo total de tus cuentas y plazos fijos, día a día.',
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
  expense_by_category: {
    group: 'analysis',
    title: 'Gastos por categoría',
    description: 'En qué categorías se van tus gastos del período, con su parte del total.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  income_by_category: {
    group: 'analysis',
    title: 'Ingresos por categoría',
    description: 'De qué categorías vienen tus ingresos del período, con su parte del total.',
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
  expense_donut: {
    group: 'analysis',
    title: 'Gastos en dona',
    description: 'En qué categorías se va el período, en proporción.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  income_donut: {
    group: 'analysis',
    title: 'Ingresos en dona',
    description: 'De qué categorías viene el período, en proporción.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  category_evolution: {
    group: 'analysis',
    title: 'Evolución de una categoría',
    description: 'Cuánto movió una categoría cada mes del año elegido.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  category_vs_inflation: {
    group: 'analysis',
    title: 'Categoría vs inflación',
    description:
      'Lo que pagaste cada mes en una categoría, contra lo que habría costado si solo siguiera la inflación.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 6,
  },
  real_salary: {
    group: 'analysis',
    title: 'Salario real',
    description:
      'Lo que cobraste cada mes en pesos y en dólares del día de cobro, contra la inflación y contra el dólar.',
    w: 6,
    h: 12,
    minW: 4,
    minH: 9,
  },
  net_by_month: {
    group: 'annual',
    title: 'Neto mensual',
    description: 'Ingresos menos gastos de cada mes del año elegido.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  income_vs_expense_by_month: {
    group: 'annual',
    title: 'Ingresos vs. gastos del año',
    description: 'Ingresos y gastos de cada mes, uno al lado del otro.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  monthly_table: {
    group: 'annual',
    title: 'Tabla mensual',
    description: 'Ingresos, gastos y neto de cada mes, con total y promedio.',
    w: 12,
    h: 10,
    minW: 6,
    minH: 6,
  },
  capital_evolution: {
    group: 'annual',
    title: 'Balance histórico',
    description: 'Todas tus cuentas más tus plazos fijos, al cierre de cada mes del año.',
    w: 12,
    h: 7,
    minW: 6,
    minH: 5,
  },
  capital_monthly: {
    group: 'analysis',
    title: 'Capital mes a mes',
    description:
      'Tus cuentas más los plazos fijos vigentes, valuados al cierre de cada mes del período.',
    w: 12,
    h: 7,
    minW: 6,
    minH: 5,
  },
  card_spending_by_month: {
    group: 'analysis',
    title: 'Gastos con tarjeta por mes',
    description: 'Lo gastado con tarjeta de crédito en cada mes que elijas, menos las anulaciones.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
  },
  card_spending_by_category: {
    group: 'analysis',
    title: 'Gastos con tarjeta por categoría',
    description:
      'En qué categorías se fue lo gastado con tarjeta en los meses que elijas, con su parte del total.',
    w: 6,
    h: 8,
    minW: 4,
    minH: 5,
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
    /** Tope de alto para cards sin gráfico: no se pueden estirar. */
    maxH?: number;
  }
>;

export type DashboardCardKey = keyof typeof DASHBOARD_CARDS;

/** Alto máximo en filas de una card: el tope propio si tiene, o el de la grilla. */
export function dashboardCardMaxH(key: DashboardCardKey): number {
  const meta = DASHBOARD_CARDS[key];
  return ('maxH' in meta ? meta.maxH : undefined) ?? DASHBOARD_MAX_H;
}
/**
 * Cards que todavía no se ofrecen: faltan desarrollar los gastos con tarjeta. No aparecen en el
 * catálogo ni en el tablero (un layout guardado que las tenga las oculta, sin perderlas). Para
 * reactivarlas, quitalas de esta lista.
 */
export const DISABLED_DASHBOARD_CARDS: readonly DashboardCardKey[] = [
  'cards_vs_limit',
  'card_spending_by_month',
  'card_spending_by_category',
];
export const isDashboardCardEnabled = (key: DashboardCardKey) =>
  !DISABLED_DASHBOARD_CARDS.includes(key);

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
      /** Sin la card gris alrededor: el contenido va directo sobre la página. Ausente = con fondo. */
      bare: z.boolean().optional(),
      /** La altura la fijó el usuario a mano: si está, no se ajusta al contenido. Ausente = automática. */
      fixedH: z.boolean().optional(),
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
  { cardKey: 'expense_by_category', x: 0, y: 15, w: 6, h: 8 },
  { cardKey: 'income_by_category', x: 6, y: 15, w: 6, h: 8 },
  { cardKey: 'recent_transactions', x: 0, y: 23, w: 6, h: 8 },
  { cardKey: 'balance_history', x: 6, y: 23, w: 6, h: 8 },
  { cardKey: 'activity_heatmap', x: 0, y: 31, w: 12, h: 6 },
];

// --- Datos anuales (GET /reporting/yearly)

export const yearlyQuerySchema = z.object({
  currency: currencySchema,
  year: z.coerce.number().int().min(1900).max(2100),
  /** "false": solo cuenta lo que está en `currency`, sin convertir lo de la otra moneda. */
  convert: z.enum(['true', 'false']).default('true'),
  /** Sin categoría, la card usa la primera que creó el usuario. */
  categoryId: z.uuid().optional(),
  /** Solo esta cuenta (saldo y plazos fijos de esa cuenta). Sin él, todas las cuentas no excluidas. */
  accountId: z.uuid().optional(),
});
export type YearlyQuery = z.infer<typeof yearlyQuerySchema>;

export interface YearlyMonth {
  /** "AAAA-MM" */
  month: string;
  income: string;
  expense: string;
  categoryIncome: string;
  categoryExpense: string;
  /** Capital total al cierre del mes: saldo de las cuentas más plazos fijos vigentes. */
  balance: string;
}

export interface YearlyData {
  currency: Currency;
  converted: boolean;
  year: number;
  /** Primer año con movimientos (para el selector). */
  firstYear: number;
  /** Categoría que se mide: la pedida o, por defecto, la primera creada. */
  categoryId: string | null;
  /** Enero hasta el mes en curso (o diciembre si el año ya cerró). Vacío si el año es futuro. */
  months: YearlyMonth[];
}

// --- Categoría contra inflación (GET /reporting/category-inflation)

export const categoryInflationQuerySchema = z.object({
  currency: currencySchema,
  year: z.coerce.number().int().min(1900).max(2100),
  /** Sin categoría, la card usa la primera que creó el usuario. */
  categoryId: z.uuid().optional(),
});
export type CategoryInflationQuery = z.infer<typeof categoryInflationQuerySchema>;

export interface CategoryInflationMonth {
  /** "AAAA-MM" */
  month: string;
  /** Gasto de la categoría en el mes; null si no hubo. */
  paid: string | null;
  /** Lo que habría costado siguiendo la inflación desde el primer mes con gasto; null sin IPC o antes de la base. */
  withInflation: string | null;
}

export interface CategoryInflationData {
  currency: Currency;
  year: number;
  firstYear: number;
  categoryId: string | null;
  /** Último mes con IPC publicado ("AAAA-MM"). */
  lastIpcMonth: string | null;
  months: CategoryInflationMonth[];
  /** Del primer mes con gasto al último con gasto e IPC. null si no hay dos meses para comparar. */
  summary: { from: string; to: string; paidPct: string; inflationPct: string } | null;
}

// --- Salario real (GET /reporting/real-salary)

export const realSalaryQuerySchema = z.object({
  year: z.coerce.number().int().min(1900).max(2100),
  /** Sin categoría, la card usa la llamada «Salario». */
  categoryId: z.uuid().optional(),
});
export type RealSalaryQuery = z.infer<typeof realSalaryQuerySchema>;

export interface RealSalaryMonth {
  /** "AAAA-MM" */
  month: string;
  /** Cobrado en pesos; null si no hubo cobro. */
  ars: string | null;
  /** Cada cobro dividido por la venta del dólar oficial de su día; null sin cobro o sin cotización. */
  usd: string | null;
  /** Lo que habría que cobrar para seguir a la inflación desde el primer mes con cobro; null sin IPC. */
  withInflation: string | null;
}

export interface RealSalaryData {
  year: number;
  firstYear: number;
  /** Categoría que se mide; null si no hay una «Salario» y el usuario no eligió otra. */
  categoryId: string | null;
  /** Último mes con IPC publicado ("AAAA-MM"). */
  lastIpcMonth: string | null;
  months: RealSalaryMonth[];
  totalArs: string;
  totalUsd: string;
  /** Del primer mes con cobro al último con cobro e IPC. null si no hay dos meses para comparar. */
  summary: {
    from: string;
    to: string;
    arsPct: string;
    usdPct: string | null;
    inflationPct: string;
  } | null;
}

// --- Gastos con tarjeta por meses (GET /reporting/card-spending)

const monthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'Mes inválido, AAAA-MM');
/** Tope del rango: diez años alcanzan para cualquier card y acota la consulta. */
const MAX_CARD_SPENDING_MONTHS = 120;
const monthIndex = (m: string) => Number(m.slice(0, 4)) * 12 + Number(m.slice(5, 7));
export const cardSpendingQuerySchema = z
  .object({
    currency: currencySchema,
    /** "AAAA-MM", inclusive. */
    from: monthSchema,
    to: monthSchema,
    /** "false": solo cuenta lo que está en `currency`, sin convertir lo de la otra moneda. */
    convert: z.enum(['true', 'false']).default('true'),
  })
  .refine((q) => monthIndex(q.from) <= monthIndex(q.to), {
    message: 'El rango está al revés',
    path: ['to'],
  })
  .refine((q) => monthIndex(q.to) - monthIndex(q.from) < MAX_CARD_SPENDING_MONTHS, {
    message: 'El rango no puede pasar de 120 meses',
    path: ['to'],
  });
export type CardSpendingQuery = z.infer<typeof cardSpendingQuerySchema>;

export interface CardSpendingData {
  currency: Currency;
  converted: boolean;
  from: string;
  to: string;
  /** Un renglón por mes del rango, aunque no tenga gastos ("0.00"). */
  months: { month: string; spent: string }[];
  /** Por categoría, de mayor a menor. */
  categories: { categoryId: string | null; amount: string; count: number }[];
}

// --- Datos del dashboard (GET /reporting/dashboard)

const dateSchema = z.iso.date();
export const dashboardQuerySchema = z
  .object({
    currency: currencySchema,
    from: dateSchema,
    to: dateSchema,
    /** "false": solo cuenta lo que está en `currency`, sin convertir lo de la otra moneda. */
    convert: z.enum(['true', 'false']).default('true'),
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
  /** Capital al cierre de cada mes del período: cuentas no excluidas más plazos fijos vigentes. */
  capital: CapitalMonth[];
  cards: { creditCardId: string; spent: string; limit: string | null }[];
  fixedDeposits: DashboardFixedDeposits;
}

export interface CapitalMonth {
  /** "AAAA-MM" */
  month: string;
  /** Saldo de las cuentas (lo disponible), sin plazos fijos. Null si el mes todavía no empezó. */
  available: string | null;
  /** Valor de los plazos fijos vigentes a esa fecha (con o sin el interés devengado, según la preferencia). Null si el mes todavía no empezó. */
  fixedDeposits: string | null;
  total: string | null;
}

/** Plazos fijos vigentes y vencidos sin cobrar, convertidos a la moneda del dashboard. */
export interface DashboardFixedDeposits {
  items: {
    id: string;
    bankName: string;
    bankEmoji: string;
    label: string | null;
    status: 'vigente' | 'vencido';
    principal: string;
    value: string;
    interest: string;
    maturityDate: string;
    daysLeft: number;
  }[];
  /** Plazos fijos que no se pudieron convertir (no hay cotización del dólar). */
  excluded: number;
}
