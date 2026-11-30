import type { Currency } from '@monetro/shared';
import type { BankParser, IncomingMail, ParsedTransaction } from '../bank-parser.js';
import { htmlToText, parseArAmount } from '../html-text.js';

const SENDER = 'mensajesyavisos@mails.santander.com.ar';

/*
 * Avisos de Santander Argentina (fixtures en ./fixtures):
 * - "Pagaste $X" (2033 Aviso de consumo credito): tarjeta, monto, cuotas, comercio, fecha y hora.
 * - "Tu pago fue anulado" (2034 Aviso anulacion de consumo credito): tarjeta, monto, cuotas y
 *   comercio, sin fecha. Se registra como ingreso en la misma tarjeta para compensar el consumo.
 * - "Aviso de transferencia confirmada" (transferencia enviada): importe, CBU de destino y fecha
 *   del mail (el aviso no trae fecha). El CBU sirve para detectar transferencias entre cuentas.
 * shortcut: faltan las transferencias recibidas; se suman con su .eml.
 */

const CARD = /Tarjeta Santander (.+?) Cr[eé]dito\s*terminada en\s*(\d{4})/i;
const AMOUNT = /(?:Monto|Importe)\s+(U\$S|USD|US\$|\$)\s*([\d.]+,\d{2})/i;
// Solo el aviso de la transferencia enviada: la recibida tiene otro texto y se ignora.
const TRANSFER_SENT = /Se realiz[oó] la siguiente transferencia/i;
const DESTINATION_CBU = /CBU de Destino\s+(\d{22})/i;
const INSTALLMENTS = /Cuotas\s+(\d+)/i;
// El comercio termina donde empieza el siguiente rótulo o el texto de pie.
const MERCHANT = /Comercio\s+(.+?)\s+(?:Fecha\s|Hora\s|Si\s|\(s\.e\.u\.o\.\))/i;
const DATE = /Fecha\s+(\d{2})\/(\d{2})\/(\d{4})/;
const TIME = /Hora\s+(\d{2}):(\d{2})/;

const currencyOf = (symbol: string): Currency => (symbol === '$' ? 'ARS' : 'USD');

function parseTransferSent(mail: IncomingMail, text: string): ParsedTransaction | null {
  const amount = AMOUNT.exec(text);
  const cbu = DESTINATION_CBU.exec(text);
  if (!amount || !cbu) return null;
  return {
    type: 'expense',
    amount: parseArAmount(amount[2]!),
    currency: currencyOf(amount[1]!.toUpperCase()),
    description: 'Transferencia enviada',
    occurredAt: mail.date,
    cardLastFour: null,
    destinationCbu: cbu[1]!,
  };
}

export const santanderParser: BankParser = {
  id: 'santander-ar',
  bankSlug: 'santander',
  senders: [SENDER],

  canParse: (mail) => mail.from === SENDER,

  parse(mail: IncomingMail): ParsedTransaction | null {
    const text = htmlToText(mail.html) || mail.text;
    if (TRANSFER_SENT.test(text)) return parseTransferSent(mail, text);
    const card = CARD.exec(text);
    const amount = AMOUNT.exec(text);
    const merchant = MERCHANT.exec(text);
    if (!card || !amount || !merchant) return null;

    const refund = /Se anul[oó] el pago/i.test(text);
    const installments = Number(INSTALLMENTS.exec(text)?.[1] ?? 1);
    const name = merchant[1]!.trim();
    const description = `${refund ? 'Anulación: ' : ''}${name}${installments > 1 ? ` (${installments} cuotas)` : ''}`;

    const date = DATE.exec(text);
    const time = TIME.exec(text);
    const occurredAt = date
      ? new Date(
          `${date[3]}-${date[2]}-${date[1]}T${time ? `${time[1]}:${time[2]}` : '12:00'}:00-03:00`,
        )
      : mail.date;

    return {
      type: refund ? 'income' : 'expense',
      amount: parseArAmount(amount[2]!),
      currency: currencyOf(amount[1]!.toUpperCase()),
      description,
      occurredAt,
      cardLastFour: card[2]!,
    };
  },
};
