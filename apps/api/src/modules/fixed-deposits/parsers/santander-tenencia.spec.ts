import { describe, expect, it } from 'vitest';
import { parseDate, parseMoney, parseSantanderTenencia, parseTna } from './santander-tenencia.js';

// Datos inventados con el mismo formato que el archivo real.
const header = [
  'Cuenta Crédito',
  'Tipo',
  'Fecha de Constitución',
  'Fecha de Vencimiento',
  'TNA',
  'Capital Inicial',
  'Tenencia valuada a hoy',
  'Resultado',
];

describe('parseo de montos, fechas y TNA del archivo', () => {
  it('lee montos en formato argentino', () => {
    expect(parseMoney('$ 76.300.000,00')).toBe('76300000.0000');
    expect(parseMoney('$ 1.000,5')).toBe('1000.5000');
    expect(parseMoney('$ 0,00')).toBeNull();
    expect(parseMoney('76300000')).toBeNull();
    expect(parseMoney(76300000)).toBeNull();
  });

  it('lee fechas dd/mm/yyyy reales', () => {
    expect(parseDate('13/11/2026')).toBe('2026-11-13');
    expect(parseDate('31/02/2026')).toBeNull();
    expect(parseDate('2026-11-13')).toBeNull();
  });

  it('lee la TNA con coma y porcentaje', () => {
    expect(parseTna('25,00%')).toBe('25.0000');
    expect(parseTna('25')).toBeNull();
    expect(parseTna('0,00%')).toBeNull();
  });
});

describe('parseSantanderTenencia', () => {
  it('convierte cada fila válida y ignora la columna de cuenta', () => {
    const result = parseSantanderTenencia([
      ['Fecha de emisión: 29/11/2026'],
      [],
      header,
      [
        '000-000000/0',
        'PRECANCELABLE',
        '13/11/2026',
        '15/11/2027',
        '25,00%',
        '$ 1.000.000,00',
        '$ 1.100.000,00',
        '+ $ 100.000,00',
      ],
    ]);
    expect(result.errors).toEqual([]);
    expect(result.items).toEqual([
      {
        line: 4,
        principal: '1000000.0000',
        tna: '25.0000',
        startDate: '2026-11-13',
        maturityDate: '2027-11-15',
      },
    ]);
  });

  it('marca como error cada fila que no se puede leer y omite las vacías', () => {
    const result = parseSantanderTenencia([
      header,
      ['000', 'PRECANCELABLE', '13/11/2026', '15/11/2027', '25,00%', '$ 1.000,00', '', ''],
      [],
      ['000', 'PRECANCELABLE', '13/11/2026', '99/99/2027', '25,00%', '$ 1.000,00', '', ''],
      ['000', 'PRECANCELABLE', '15/11/2027', '13/11/2026', '25,00%', '$ 1.000,00', '', ''],
    ]);
    expect(result.items.map((i) => i.line)).toEqual([2]);
    expect(result.errors.map((e) => e.line)).toEqual([4, 5]);
    expect(result.errors[0]!.message).toBe('No pude leer fecha de vencimiento');
    expect(result.errors[1]!.message).toBe(
      'El vencimiento tiene que ser posterior a la constitución',
    );
  });

  it('avisa si el archivo no tiene el encabezado esperado', () => {
    const result = parseSantanderTenencia([['Otra cosa', 'Columnas']]);
    expect(result.items).toEqual([]);
    expect(result.errors).toHaveLength(1);
  });
});
