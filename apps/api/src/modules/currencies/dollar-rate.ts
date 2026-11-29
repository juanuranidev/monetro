import type { DollarRate } from '@monetro/shared';

/** Respuesta de Ámbito: `{"compra":"1.575,00","venta":"1.625,00","fecha":"27/11/2026 - 18:55",…}`. */
export function parseAmbitoRate(body: unknown): DollarRate {
  const { compra, venta, fecha } = body as Record<string, unknown>;
  const amount = (v: unknown) => {
    const s = String(v).replaceAll('.', '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(s) || Number(s) <= 0)
      throw new Error(`Cotización inválida: ${String(v)}`);
    return s;
  };
  const m = /^(\d{2})\/(\d{2})\/(\d{4}) - (\d{2}):(\d{2})$/.exec(String(fecha));
  if (!m) throw new Error(`Fecha inválida: ${String(fecha)}`);
  const [, d, mo, y, h, mi] = m;
  return {
    buy: amount(compra),
    sell: amount(venta),
    publishedAt: new Date(`${y}-${mo}-${d}T${h}:${mi}:00-03:00`).toISOString(),
  };
}
