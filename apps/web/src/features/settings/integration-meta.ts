import type { IntegrationInfo, IntegrationMethod } from '@monetro/shared';

/** Etiqueta visible del método de conexión, según el catálogo de integraciones. */
export const METHOD_LABEL: Record<IntegrationMethod, string> = {
  app: 'Se conecta por aplicación',
  mail: 'Se conecta por mail',
  soon: 'Próximamente',
};

/** Slug del logo en BankLogo para cada integración del catálogo. */
export const BANK_LOGO_SLUG: Record<IntegrationInfo['slug'], string> = {
  'mercado-pago': 'mercadopago',
  santander: 'santander',
  galicia: 'galicia',
};

export const LOGO_TILE = 'size-9 rounded-lg text-base';
