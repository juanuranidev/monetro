/**
 * Qué remitente pertenece a cada banco, para agrupar los mails procesados.
 * Tiene que coincidir con los remitentes de los parsers de la API (mail-ingestion/parsers).
 */
const BANK_SENDERS: Record<string, string[]> = {
  'Banco Santander': ['mensajesyavisos@mails.santander.com.ar'],
};

export const OTHER_BANK = 'Otros bancos';

/** Nombre del banco de un remitente, o "Otros bancos" si no hay plantilla para él. */
export function bankOf(from: string) {
  const addr = from.trim().toLowerCase();
  const bank = Object.keys(BANK_SENDERS).find((name) =>
    BANK_SENDERS[name]!.some((s) => addr.includes(s)),
  );
  return bank ?? OTHER_BANK;
}
