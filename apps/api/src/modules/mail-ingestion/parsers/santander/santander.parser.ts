import type { Currency } from '@monetro/shared';
import type { BankParser, IncomingMail, ParsedTransaction } from '../bank-parser.js';
import { htmlToText, parseArAmount } from '../html-text.js';

const SENDER = 'mensajesyavisos@mails.santander.com.ar';

/*
 * Avisos de Santander Argentina (fixtures en ./fixtures):
 * - "Pagaste $X" (2033 Aviso de consumo credito): tarjeta, monto, cuotas, comercio, fecha y hora.
 * - "Tu pago fue anulado" (2034 Aviso anulacion de consumo credito): tarjeta, monto, cuotas y
 *   comercio, sin fecha. Se registra como ingreso en la misma tarjeta para compensar el consumo.
 * shortcut: faltan las transferencias enviadas y recibidas; se suman con sus .eml.
 */

const CARD = /Tarjeta Santander (.+?) Cr[eé]dito\s*terminada en\s*(\d{4})/i;
const AMOUNT = /Monto\s+(U\$S|USD|US\$|\$)\s*([\d.]+,\d{2})/i;
const INSTALLMENTS = /Cuotas\s+(\d+)/i;
// El comercio termina donde empieza el siguiente rótulo o el texto de pie.
const MERCHANT = /Comercio\s+(.+?)\s+(?:Fecha\s|Hora\s|Si\s|\(s\.e\.u\.o\.\))/i;
const DATE = /Fecha\s+(\d{2})\/(\d{2})\/(\d{4})/;
const TIME = /Hora\s+(\d{2}):(\d{2})/;

const currencyOf = (symbol: string): Currency => (symbol === '$' ? 'ARS' : 'USD');

export const santanderParser: BankParser = {
  id: 'santander-ar',
  senders: [SENDER],

  canParse: (mail) => mail.from === SENDER,

  parse(mail: IncomingMail): ParsedTransaction | null {
    const text = htmlToText(mail.html) || mail.text;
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
