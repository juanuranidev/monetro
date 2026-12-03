import { DASHBOARD_CARD_KEYS, DASHBOARD_COLS, type DashboardLayout } from '@monetro/shared';

/**
 * Layouts guardados antes de separar "Gastos e ingresos por categoría" en dos cards: la card vieja
 * (`by_category`) pasa a gastos, en su lugar, y ingresos queda al lado si entra o debajo. Cualquier
 * otra clave que ya no existe se descarta, para que el tablero nunca falle al validar.
 */
export function migrateLayout(layout: DashboardLayout): DashboardLayout {
  const known = new Set<string>(DASHBOARD_CARD_KEYS);
  const stored = layout as { cardKey: string; x: number; y: number; w: number; h: number }[];
  const out: DashboardLayout = [];
  for (const card of stored) {
    if (card.cardKey === 'by_category') {
      const beside = card.x + card.w * 2 <= DASHBOARD_COLS;
      out.push({ ...card, cardKey: 'expense_by_category' });
      out.push({
        ...card,
        cardKey: 'income_by_category',
        x: beside ? card.x + card.w : card.x,
        y: beside ? card.y : card.y + card.h,
      });
    } else if (known.has(card.cardKey)) {
      out.push(card as DashboardLayout[number]);
    }
  }
  // Una card no puede repetirse: gana la primera.
  return out.filter((c, i) => out.findIndex((o) => o.cardKey === c.cardKey) === i);
}
