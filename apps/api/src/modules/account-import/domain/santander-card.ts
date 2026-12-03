import { type CardBrand, type CardLevel, CARD_LEVELS, type Currency } from '@monetro/shared';
import { DomainError } from '../../../common/domain-error.js';
import { money, shortDate } from './santander-statement.js';

/**
 * Tarjeta de crédito dentro del resumen de cuenta de Santander (PDF con texto): marca, últimos 4, límite
 * de compras y la sección "Consumos del mes". Impuestos, bonificaciones y pagos no se leen acá.
 */

export interface StatementCardConsumption {
  date: string;
  description: string;
  amount: string;
  currency: Currency;
}

export interface StatementCard {
  lastFour: string;
  brand: CardBrand;
  level: CardLevel;
  limit: string | null;
  consumptions: StatementCardConsumption[];
}

const BRANDS: CardBrand[] = ['visa', 'mastercard', 'amex'];
const CARD_HEADER = /^Total consumos .*\|\s*Tarjeta terminada en (\d{4})\s*$/;
const BAD_CONSUMPTION = 'No pude leer un consumo de la tarjeta del resumen. No se creó nada.';

/** Lee las tarjetas del resumen. Sin sección de consumos de tarjeta, devuelve una lista vacía. */
export function readSantanderCards(text: string): StatementCard[] {
  const lines = text.split('\n').map((l) => l.trim());
  const brand = BRANDS.find((b) => new RegExp(`Tarjeta Santander ${b}(?![a-z])`, 'i').test(text));
  if (!brand) return [];
  const levelName = new RegExp(`${brand} (${CARD_LEVELS.join('|')})(?![a-z])`, 'i').exec(text)?.[1];
  const level = (levelName?.toLowerCase() ?? 'classic') as CardLevel;
  const limitRaw = /L[ií]mites\s+Compras\s+\$\s*([\d.]+,\d{2})/.exec(text)?.[1];
  const limit = limitRaw ? money(limitRaw) : null;

  const cards: StatementCard[] = [];
  for (let i = 0; i < lines.length; i++) {
    const lastFour = CARD_HEADER.exec(lines[i]!)?.[1];
    if (!lastFour) continue;
    const consumptions: StatementCardConsumption[] = [];
    let day: string | null = null;
    for (i++; i < lines.length && !/^Consumos totales/.test(lines[i]!); i++) {
      const rest = lines[i]!.replace(/^(\d{2}\/\d{2}\/\d{2})\s*/, (_, d: string) => {
        day = shortDate(d);
        return '';
      });
      const body = /^\d{6}\s+(.+)$/.exec(rest)?.[1];
      if (!body) continue;
      const usd = /^(.*?)\s+U\$S\s*([\d.]+,\d{2})$/.exec(body);
      const ars = /^(.*?)\s+\$\s*([\d.]+,\d{2})$/.exec(body);
      const [, raw, value] = usd ?? ars ?? [];
      const amount = value ? money(value) : null;
      if (!day || !raw || !amount) throw new DomainError('VALIDATION_ERROR', BAD_CONSUMPTION);
      const cuota = /^(.*?)\s+(\d{2}) de (\d{2})$/.exec(raw);
      consumptions.push({
        date: day,
        description: cuota ? `${cuota[1]} (cuota ${+cuota[2]!} de ${+cuota[3]!})` : raw,
        amount,
        currency: usd ? 'USD' : 'ARS',
      });
    }
    cards.push({ lastFour, brand, level, limit, consumptions });
  }
  return cards;
}
