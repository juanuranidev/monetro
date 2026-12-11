import { Decimal } from 'decimal.js';
import { DomainError } from '../../../common/domain-error.js';

/**
 * Resumen de cuenta de Santander (PDF con texto). Lo que se lee: CBU, número de cuenta, saldo total al
 * cierre y la tabla "Inversiones > Plazos Fijos". Nombre, CUIL, domicilio y movimientos no se guardan acá.
 */

export interface StatementFixedDeposit {
  startDate: string;
  maturityDate: string;
  principal: string;
  tna: string;
  number: string;
}

export interface ReadAccountStatement {
  cbu: string;
  /** Número de cuenta tal cual viene ("999-999999/9"), para cruzarlo con el Excel. */
  accountNumber: string;
  /** Saldo total en pesos al corte, con signo, 4 decimales. */
  balance: string;
  /** Saldo total en dólares ("U$S") al corte, con signo. Cero si el resumen no lo trae. */
  balanceUsd: string;
  /** Fecha de corte del saldo ("AAAA-MM-DD"). Lo que pasó después no está en el saldo. */
  cutDate: string;
  fixedDeposits: StatementFixedDeposit[];
}

const NOT_A_STATEMENT =
  'No reconozco este PDF como resumen de cuenta de Santander. No se creó nada.';

/** "$ 1.234.567,89" → "1234567.8900". Null si no es un monto. */
export const money = (raw: string): string | null => {
  const cleaned = raw.replace(/\s/g, '');
  if (!/^-?\d{1,3}(\.\d{3})*,\d{1,4}$/.test(cleaned) && !/^-?\d+,\d{1,4}$/.test(cleaned))
    return null;
  return new Decimal(cleaned.replace(/\./g, '').replace(',', '.')).toFixed(4);
};

/** "24/11/26" → "2026-11-24". Null si la fecha no existe. */
export const shortDate = (raw: string): string | null => {
  const m = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(raw);
  if (!m) return null;
  const iso = `20${m[3]}-${m[2]}-${m[1]}`;
  const date = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso ? null : iso;
};

const PLAZO_ROW =
  /^(\d{2}\/\d{2}\/\d{2})\s+(\d{2}\/\d{2}\/\d{2})\s+\d+\s+(\d+-\d+)\s+(\d{1,3},\d{1,4})%\s+\d{1,3},\d{1,4}%\s+\$\s*([\d.]+,\d{2})/gm;

/** Lee el texto del resumen. Si no tiene las secciones esperadas, no lo acepta. */
export function readSantanderStatement(text: string): ReadAccountStatement {
  const cbu = /CBU:\s*(\d{22})/.exec(text)?.[1];
  const accountNumber = /Cuenta\s+(\d{3}-\d{6}\/\d)/.exec(text)?.[1];
  const balanceRaw = /Saldo total al (\d{2}\/\d{2}\/\d{2})[\s\S]*?(-?)\$\s*([\d.]+,\d{2})/.exec(
    text,
  );
  if (!cbu || !accountNumber || !balanceRaw || !/Santander/i.test(text)) {
    throw new DomainError('VALIDATION_ERROR', NOT_A_STATEMENT);
  }
  const balance = money(`${balanceRaw[2]}${balanceRaw[3]}`);
  const cutDate = shortDate(balanceRaw[1]!);
  // "Total en pesos  Total en dólares" / "$ 1.234,00  U$S 56,00": el saldo en dólares va después del de pesos.
  const usdRaw = /Total en d[óo]lares\s*-?\$\s*[\d.]+,\d{2}\s+(-?)U\$S\s*(-?)([\d.]+,\d{2})/.exec(
    text,
  );
  const balanceUsd = (usdRaw && money(`${usdRaw[1] || usdRaw[2]}${usdRaw[3]}`)) ?? '0.0000';
  if (balance === null || cutDate === null)
    throw new DomainError('VALIDATION_ERROR', NOT_A_STATEMENT);

  const fixedDeposits: StatementFixedDeposit[] = [];
  for (const m of text.matchAll(PLAZO_ROW)) {
    const [, start, end, number, tna, principal] = m;
    const startDate = shortDate(start!);
    const maturityDate = shortDate(end!);
    const principalMoney = money(principal!);
    const tnaValue = new Decimal(tna!.replace(',', '.'));
    if (
      !startDate ||
      !maturityDate ||
      !principalMoney ||
      maturityDate <= startDate ||
      tnaValue.lte(0)
    ) {
      throw new DomainError(
        'VALIDATION_ERROR',
        'No pude leer un plazo fijo del resumen. No se creó nada.',
      );
    }
    fixedDeposits.push({
      startDate,
      maturityDate,
      principal: principalMoney,
      tna: tnaValue.toFixed(4),
      number,
    });
  }
  return { cbu, accountNumber, balance, balanceUsd, cutDate, fixedDeposits };
}
