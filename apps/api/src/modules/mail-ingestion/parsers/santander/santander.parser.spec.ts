import { readFileSync } from 'node:fs';
import { toIncomingMail } from '../../infrastructure/imap.js';
import type { IncomingMail } from '../bank-parser.js';
import { santanderParser } from './santander.parser.js';

const fixture = (name: string) =>
  toIncomingMail(readFileSync(new URL(`./fixtures/${name}.eml`, import.meta.url)), name);

describe('plantilla Santander', () => {
  it('lee un consumo con tarjeta de crédito', async () => {
    const mail = await fixture('consumo-credito');
    expect(santanderParser.canParse(mail)).toBe(true);
    expect(santanderParser.parse(mail)).toEqual({
      type: 'expense',
      amount: '19898.25',
      currency: 'ARS',
      description: 'MERPAGO*CARREFOUR',
      occurredAt: new Date('2026-11-26T14:26:00-03:00'),
      cardLastFour: '4242',
    });
  });

  it('lee una anulación como ingreso en la misma tarjeta, con la fecha del mail', async () => {
    const mail = await fixture('anulacion-consumo-credito');
    expect(santanderParser.parse(mail)).toEqual({
      type: 'income',
      amount: '7914.00',
      currency: 'ARS',
      description: 'Anulación: UBR PENDINGUB',
      occurredAt: mail.date,
      cardLastFour: '4242',
    });
  });

  it('lee una transferencia enviada con el CBU de destino, con la fecha del mail', async () => {
    const mail = await fixture('transferencia-enviada');
    expect(santanderParser.parse(mail)).toEqual({
      type: 'expense',
      amount: '50000.00',
      currency: 'ARS',
      description: 'Transferencia enviada',
      occurredAt: mail.date,
      cardLastFour: null,
      destinationCbu: '1111111111111111111111',
    });
  });

  it('no toma una transferencia recibida como gasto', async () => {
    const base = await fixture('transferencia-enviada');
    const received = base.html.replace(
      'Se realizó la siguiente transferencia a tu nombre:',
      'Recibiste una transferencia',
    );
    expect(santanderParser.parse({ ...base, html: received })).toBeNull();
  });

  it('marca cuotas, dólares y descarta lo que no es un aviso de movimiento', async () => {
    const base = await fixture('consumo-credito');
    const variant = (html: string): IncomingMail => ({ ...base, html });
    const usd = base.html
      .replace('$19.898,25', 'U$S 25,50')
      .replace(/(Cuotas<\/div>.*?<strong[^>]*>)1</s, '$13<');
    expect(santanderParser.parse(variant(usd))).toMatchObject({
      amount: '25.50',
      currency: 'USD',
      description: 'MERPAGO*CARREFOUR (3 cuotas)',
    });
    expect(santanderParser.parse(variant('<p>Tu resumen ya está disponible</p>'))).toBeNull();
    expect(santanderParser.canParse({ ...base, from: 'otro@banco.com' })).toBe(false);
  });
});
