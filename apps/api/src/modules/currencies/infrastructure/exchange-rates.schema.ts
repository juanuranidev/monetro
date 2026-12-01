import {
  date,
  index,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

/**
 * Histórico del dólar por fecha y casa (oficial, blue, …). Es también la caché: lo que está
 * acá no se vuelve a pedir a la API.
 */
export const exchangeRates = pgTable(
  'exchange_rates',
  {
    id: uuid().primaryKey(),
    date: date({ mode: 'string' }).notNull(),
    /** Casa de cambio tal como la nombra ArgentinaDatos: `oficial`, `blue`, `bolsa`… */
    casa: text().notNull(),
    buy: numeric({ precision: 20, scale: 4 }).notNull(),
    sell: numeric({ precision: 20, scale: 4 }).notNull(),
    /** Cuándo se trajo de la API: sirve para avisar que un dato viejo es el último disponible. */
    fetchedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex('exchange_rates_date_casa_uidx').on(t.date, t.casa),
    index('exchange_rates_casa_date_idx').on(t.casa, t.date),
  ],
);
