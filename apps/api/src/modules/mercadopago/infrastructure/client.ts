import type { PaymentParties } from '../domain/settlement.js';

export const MERCADOPAGO_CLIENT = Symbol('MERCADOPAGO_CLIENT');

const BASE_URL = 'https://api.mercadopago.com';

/** Error de la API. `status` 401 = token inválido o vencido. Nunca lleva el token. */
export class MercadoPagoError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Un reporte de cuenta pedido a Mercado Pago (manual o programado). */
export interface MercadoPagoReport {
  id: string;
  fileName: string;
  status: string;
  beginDate: Date;
  createdAt: Date;
  /** Pedido por Monetro (true) o generado por el programado diario de Mercado Pago (false). */
  manual: boolean;
}

export interface MercadoPagoClient {
  /** Usuario al que pertenece el token. */
  me(token: string): Promise<{ id: string; siteId: string }>;
  /** Pide un reporte de cuenta para el rango. Queda pendiente hasta que Mercado Pago lo genera. */
  requestReport(token: string, begin: Date, end: Date): Promise<void>;
  /** Reportes de cuenta ya pedidos (pendientes y procesados). */
  reports(token: string): Promise<MercadoPagoReport[]>;
  /** Contenido CSV de un reporte procesado. */
  downloadReport(token: string, fileName: string): Promise<string>;
  /** Quién cobra y quién paga un pago; null si el id no es un pago. */
  paymentParties(token: string, paymentId: string): Promise<PaymentParties | null>;
}

const str = (v: unknown) => (typeof v === 'number' || typeof v === 'string' ? String(v) : null);

async function request(token: string, method: string, path: string, body?: unknown) {
  const res = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) throw new MercadoPagoError(res.status, `Mercado Pago respondió ${res.status}`);
  return res;
}

/** Cliente real de la API de Mercado Pago (solo lectura, salvo el pedido de reporte). */
export const mercadoPagoHttpClient: MercadoPagoClient = {
  async me(token) {
    const body = (await (await request(token, 'GET', '/users/me')).json()) as Record<
      string,
      unknown
    >;
    const siteId = typeof body.site_id === 'string' ? body.site_id : '';
    return { id: String(body.id), siteId };
  },

  async requestReport(token, begin, end) {
    await request(token, 'POST', '/v1/account/settlement_report', {
      begin_date: begin.toISOString(),
      end_date: end.toISOString(),
    });
  },

  async reports(token) {
    const list = (await (
      await request(token, 'GET', '/v1/account/settlement_report/list')
    ).json()) as Record<string, unknown>[];
    return list.map((r) => ({
      id: String(r.id),
      fileName: typeof r.file_name === 'string' ? r.file_name : '',
      status: typeof r.status === 'string' ? r.status : '',
      beginDate: new Date(typeof r.begin_date === 'string' ? r.begin_date : 0),
      createdAt: new Date(typeof r.date_created === 'string' ? r.date_created : 0),
      manual: r.created_from === 'manual',
    }));
  },

  async downloadReport(token, fileName) {
    const res = await request(
      token,
      'GET',
      `/v1/account/settlement_report/${encodeURIComponent(fileName)}`,
    );
    return res.text();
  },

  async paymentParties(token, paymentId) {
    let res: Response;
    try {
      res = await request(token, 'GET', `/v1/payments/${encodeURIComponent(paymentId)}`);
    } catch (e) {
      if (e instanceof MercadoPagoError && e.status === 404) return null;
      throw e;
    }
    const p = (await res.json()) as Record<string, unknown> & {
      collector?: { id?: unknown } | null;
      payer?: { id?: unknown } | null;
      collector_id?: unknown;
      payer_id?: unknown;
    };
    return {
      collectorId: str(p.collector_id ?? p.collector?.id),
      payerId: str(p.payer?.id ?? p.payer_id),
    };
  },
};
