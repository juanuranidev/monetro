import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/domain-error.js';
import { readSantanderCards } from './santander-card.js';

// Texto inventado con el mismo orden que el resumen real (datos ficticios; tarjeta terminada en 4242).
const TEXT = `Límites
Compras
$ 1.500.000,00
Total consumos Juan Perez | Tarjeta terminada en 4242
Fecha Comprobante Descripción Pesos Dólares
06/07/26 123456 Comercio uno 05 de 06 $ 10.000,00
31/10/26 123457 Servicio digital usd 5,99 U$S 5,99
31/10/26
123458 Cafetería $ 2.500,50
5 - 13
Consumos totales $ 12.500,50 U$S 5,99
Impuestos
Tarjeta Santander Visa Crédito
tarjeta Santander VISA Black de crédito`;

describe('readSantanderCards', () => {
  it('lee marca, nivel, límite y consumos con cuotas y dólares', () => {
    expect(readSantanderCards(TEXT)).toEqual([
      {
        lastFour: '4242',
        brand: 'visa',
        level: 'black',
        limit: '1500000.0000',
        consumptions: [
          {
            date: '2026-07-06',
            description: 'Comercio uno (cuota 5 de 6)',
            amount: '10000.0000',
            currency: 'ARS',
          },
          {
            date: '2026-10-31',
            description: 'Servicio digital usd 5,99',
            amount: '5.9900',
            currency: 'USD',
          },
          { date: '2026-10-31', description: 'Cafetería', amount: '2500.5000', currency: 'ARS' },
        ],
      },
    ]);
  });

  it('sin tarjeta en el resumen no devuelve nada', () => {
    expect(readSantanderCards('Mi resumen de cuenta')).toEqual([]);
  });

  it('un consumo ilegible frena la lectura', () => {
    expect(() => readSantanderCards(TEXT.replace('$ 2.500,50', 'x'))).toThrow(DomainError);
  });
});
