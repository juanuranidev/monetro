import { type ParseResult, parseSantanderTenencia } from './santander-tenencia.js';

/**
 * Plantillas de plazos fijos por banco (slug del catálogo). Un banco sin entrada acá no se procesa,
 * aunque la base lo tenga cargado.
 */
export const FIXED_DEPOSIT_PARSERS: Record<string, (rows: unknown[][]) => ParseResult> = {
  santander: parseSantanderTenencia,
};
