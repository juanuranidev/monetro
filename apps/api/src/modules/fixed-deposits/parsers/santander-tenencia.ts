import { Decimal } from 'decimal.js';

/**
 * Archivo "Tenencia de activos" de Santander (xlsx). Encabezado en alguna fila, celdas de texto:
 * "Fecha de Constitución", "Fecha de Vencimiento", "TNA" ("25,00%"), "Capital Inicial" ("$ 76.300.000,00").
 * La columna de cuenta del banco se ignora: la cuenta de origen la elige el usuario.
 */

export interface ParsedFixedDeposit {
  line: number;
  principal: string;
  tna: string;
  startDate: string;
  maturityDate: string;
}

export interface ParseResult {
  items: ParsedFixedDeposit[];
  errors: { line: number; message: string }[];
}

type Cell = unknown;

const normalize = (value: unknown) =>
  (typeof value === 'string' ? value : '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase();

const HEADERS = {
  start: 'fecha de constitucion',
  maturity: 'fecha de vencimiento',
  tna: 'tna',
  principal: 'capital inicial',
} as const;

const DATE = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** dd/mm/yyyy real, o null. */
export const parseDate = (value: Cell): string | null => {
  if (typeof value !== 'string') return null;
  const m = DATE.exec(value.trim());
  if (!m) return null;
  const [, d, mo, y] = m;
  const iso = `${y}-${mo}-${d}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
};

/** "$ 76.300.000,00" → "76300000.0000". Null si no es un monto positivo. */
export const parseMoney = (value: Cell): string | null => {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\$/g, '').replace(/\s/g, '');
  if (!/^\d{1,3}(\.\d{3})*(,\d{1,4})?$/.test(cleaned)) return null;
  const amount = new Decimal(cleaned.replace(/\./g, '').replace(',', '.'));
  return amount.gt(0) && amount.decimalPlaces() <= 4 && amount.trunc().toFixed().length <= 16
    ? amount.toFixed(4)
    : null;
};

/** "25,00%" → "25.0000". Null si no es una TNA positiva. */
export const parseTna = (value: Cell): string | null => {
  if (typeof value !== 'string') return null;
  const cleaned = value.replace(/\s/g, '');
  if (!/^\d{1,3}(,\d{1,4})?%$/.test(cleaned)) return null;
  const tna = new Decimal(cleaned.slice(0, -1).replace(',', '.'));
  return tna.gt(0) ? tna.toFixed(4) : null;
};

const findHeader = (rows: Cell[][]) => {
  for (let i = 0; i < rows.length; i++) {
    const names = (rows[i] ?? []).map(normalize);
    const col = (name: string) => names.indexOf(name);
    const cols = {
      start: col(HEADERS.start),
      maturity: col(HEADERS.maturity),
      tna: col(HEADERS.tna),
      principal: col(HEADERS.principal),
    };
    if (Object.values(cols).every((c) => c >= 0)) return { index: i, cols };
  }
  return null;
};

export function parseSantanderTenencia(rows: Cell[][]): ParseResult {
  const header = findHeader(rows);
  if (!header) {
    return {
      items: [],
      errors: [
        {
          line: 0,
          message: 'No reconozco el formato. Subí el archivo de tenencia de activos de Santander.',
        },
      ],
    };
  }
  const { cols } = header;
  const items: ParsedFixedDeposit[] = [];
  const errors: ParseResult['errors'] = [];

  rows.forEach((row, index) => {
    if (index <= header.index) return;
    const cells = row ?? [];
    if (
      cells.every(
        (c) => c === null || c === undefined || (typeof c === 'string' && c.trim() === ''),
      )
    )
      return;

    const line = index + 1;
    const problems: string[] = [];
    const principal = parseMoney(cells[cols.principal]);
    const tna = parseTna(cells[cols.tna]);
    const startDate = parseDate(cells[cols.start]);
    const maturityDate = parseDate(cells[cols.maturity]);
    if (!principal) problems.push('capital inicial');
    if (!tna) problems.push('TNA');
    if (!startDate) problems.push('fecha de constitución');
    if (!maturityDate) problems.push('fecha de vencimiento');
    if (problems.length || !principal || !tna || !startDate || !maturityDate) {
      errors.push({ line, message: `No pude leer ${problems.join(', ')}` });
    } else if (startDate >= maturityDate) {
      errors.push({ line, message: 'El vencimiento tiene que ser posterior a la constitución' });
    } else {
      items.push({ line, principal, tna, startDate, maturityDate });
    }
  });

  return { items, errors };
}
