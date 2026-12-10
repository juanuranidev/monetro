import { Decimal } from 'decimal.js';

/** Serie del IPC: "AAAA-MM" → variación mensual en % (string, nunca float). */
export type IpcSeries = Record<string, string>;

/** Respuesta de argentinadatos: `[{ fecha: "2026-10-31", valor: 2.2 }, …]`. */
export function parseIpcResponse(body: unknown): IpcSeries {
  if (!Array.isArray(body)) throw new Error('Respuesta de IPC inválida');
  const out: IpcSeries = {};
  for (const row of body) {
    const { fecha, valor } = row as Record<string, unknown>;
    if (
      typeof fecha !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(fecha) ||
      typeof valor !== 'number'
    )
      throw new Error(`Fila de IPC inválida: ${JSON.stringify(row)}`);
    out[fecha.slice(0, 7)] = String(valor);
  }
  if (Object.keys(out).length === 0) throw new Error('IPC vacío');
  return out;
}

export const lastIpcMonth = (series: IpcSeries) => Object.keys(series).sort().at(-1) ?? null;

export interface InflationPoint {
  month: string;
  paid: string | null;
  /** Lo que habría costado si solo siguiera la inflación desde el primer mes con pago. */
  withInflation: string | null;
}

/**
 * Compara lo pagado cada mes con lo que habría costado siguiendo la inflación. La base es el
 * primer mes con pago. Sin IPC de un mes (o antes de la base), `withInflation` queda en null;
 * un mes sin pago queda en null, no en cero.
 */
export function followInflation(paidByMonth: { month: string; paid: string }[], series: IpcSeries) {
  const last = lastIpcMonth(series);
  const base = paidByMonth.find((m) => new Decimal(m.paid).gt(0));
  let factor = new Decimal(1);
  let comparable: { month: string; paid: string; withInflation: string } | null = null;
  const points: InflationPoint[] = paidByMonth.map((m) => {
    const paid = new Decimal(m.paid).gt(0) ? m.paid : null;
    if (!base || m.month < base.month) return { month: m.month, paid, withInflation: null };
    if (m.month > base.month) {
      const pct = series[m.month];
      if (pct === undefined || !last || m.month > last)
        return { month: m.month, paid, withInflation: null };
      factor = factor.times(new Decimal(pct).div(100).plus(1));
    }
    const withInflation = new Decimal(base.paid).times(factor).toFixed(2);
    if (paid) comparable = { month: m.month, paid, withInflation };
    return { month: m.month, paid, withInflation };
  });
  const c = comparable as { month: string; paid: string; withInflation: string } | null;
  const pct = (to: string) =>
    base ? new Decimal(to).div(base.paid).minus(1).times(100).toFixed(1) : null;
  return {
    points,
    lastIpcMonth: last,
    /** Del primer mes con pago al último con pago e IPC. null si no hay dos meses que comparar. */
    summary:
      base && c && c.month > base.month
        ? {
            from: base.month,
            to: c.month,
            paidPct: pct(c.paid)!,
            inflationPct: pct(c.withInflation)!,
          }
        : null,
  };
}
