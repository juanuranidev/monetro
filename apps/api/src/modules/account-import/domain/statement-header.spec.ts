import { describe, expect, it } from 'vitest';
import { readHeaderTotals } from './statement-header.js';

// Posiciones como en un resumen real (montos inventados): pesos a la izquierda, dólares a la derecha,
// centavos en superíndice (y más alto). El orden de los fragmentos es el del PDF: mezclado.
const items = [
  { str: 'Total en pesos', x: 37, y: 550.4 },
  { str: 'Total en dólares', x: 165, y: 550.4 },
  { str: '$', x: 37, y: 532.1 },
  { str: 'U$S', x: 165, y: 532.1 },
  { str: '1.234', x: 45.9, y: 531.8 },
  { str: '12', x: 188.3, y: 531.8 },
  { str: '56', x: 90, y: 536.3 },
  { str: '07', x: 197.8, y: 536.3 },
];

describe('readHeaderTotals', () => {
  it('separa el total en pesos y el total en dólares', () => {
    expect(readHeaderTotals(items)).toBe('$ 1.234,56  U$S 12,07');
  });

  it('sin el encabezado devuelve null', () => {
    expect(readHeaderTotals(items.slice(2))).toBeNull();
  });
});
