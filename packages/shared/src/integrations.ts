/**
 * Catálogo fijo de las integraciones bancarias: qué lee cada una y qué ignora. Sin base de datos.
 * Los textos describen el código vigente (settlement.ts y santander.parser.ts), no un plan.
 */

export const INTEGRATION_METHODS = ['app', 'mail', 'soon'] as const;
export type IntegrationMethod = (typeof INTEGRATION_METHODS)[number];

export interface IntegrationInfo {
  slug: 'mercado-pago' | 'santander' | 'galicia';
  name: string;
  /** `app`: se conecta con la API de la entidad. `mail`: se lee del mail. `soon`: todavía no. */
  method: IntegrationMethod;
  /** Qué lee, en castellano. */
  reads: string[];
  /** Qué ignora y por qué. */
  ignores: string[];
  /** Pasos para conectar. */
  steps: string[];
}

export const INTEGRATIONS: readonly IntegrationInfo[] = [
  {
    slug: 'mercado-pago',
    name: 'Mercado Pago',
    method: 'app',
    reads: [
      'Cobros con saldo de Mercado Pago: entran como ingresos.',
      'Cobros por transferencia bancaria recibidos de otra persona: entran como ingresos.',
      'Cargas de saldo propias desde tu banco: entran como ingresos excluidos de estadísticas, porque no son ingresos reales.',
      'Retiros y pagos que salen del saldo: entran como gastos.',
    ],
    ignores: [
      'Transferencias que no son para vos: no son tuyas, así que no se cargan.',
      'Líneas sin monto válido: no tienen un movimiento que cargar.',
    ],
    steps: [
      'Creá una aplicación en Mercado Pago Developers con tu cuenta de Argentina.',
      'Copiá el Access Token de producción de esa aplicación (empieza con APP_USR-).',
      'Pegá el token en Monetro junto con el saldo actual de Mercado Pago.',
      'Monetro crea la cuenta "Mercado Pago" y trae los últimos 80 días; después sincroniza cada 15 minutos.',
    ],
  },
  {
    slug: 'santander',
    name: 'Banco Santander',
    method: 'mail',
    reads: [
      'Consumos con tarjeta de crédito: se cargan como gastos en la tarjeta.',
      'Anulaciones de consumo: se cargan como ingresos en la misma tarjeta, para compensar el consumo.',
      'Transferencias enviadas: se cargan como gastos, con el CBU de destino para detectar transferencias entre tus cuentas.',
    ],
    ignores: [
      'Transferencias recibidas: su aviso tiene otro texto y todavía no hay plantilla para leerlo.',
      'Consumos con tarjeta de débito: todavía no hay plantilla para leerlos.',
      'Otros avisos (resúmenes, pagos de tarjeta, avisos informativos): no traen un movimiento que cargar.',
    ],
    steps: [
      'Activá la verificación en dos pasos en tu cuenta de Google.',
      'Generá una contraseña de aplicación en myaccount.google.com/apppasswords.',
      'Conectá la casilla de Gmail en Monetro con esa contraseña (16 letras).',
      'Elegí la cuenta por defecto para los avisos que no tienen una tarjeta reconocible.',
    ],
  },
  {
    slug: 'galicia',
    name: 'Banco Galicia',
    method: 'soon',
    reads: [],
    ignores: [],
    steps: [],
  },
];
