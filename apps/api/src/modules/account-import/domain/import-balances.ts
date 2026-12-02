import { Decimal } from 'decimal.js';

/**
 * Saldos de una importación. El saldo del resumen es al corte: incluye los movimientos hasta esa fecha,
 * no los posteriores (que vienen del Excel). Los posteriores se suman encima del saldo del corte.
 * Los plazos fijos que se crean salen de la cuenta con su movimiento de salida, así que el saldo inicial
 * los suma para que el saldo del corte quede igual después de crearlos.
 */

export interface ImportMovement {
  /** AAAA-MM-DD. */
  date: string;
  type: 'income' | 'expense';
  /** Positivo. */
  amount: string;
}

export interface ImportBalancesInput {
  bankBalance: string;
  cutDate: string;
  movements: ImportMovement[];
  fixedDepositsTotal: Decimal;
}

const signed = (m: ImportMovement) =>
  m.type === 'income' ? new Decimal(m.amount) : new Decimal(m.amount).neg();

const sum = (list: ImportMovement[]) =>
  list.reduce((acc, m) => acc.plus(signed(m)), new Decimal(0));

export function importBalances(input: ImportBalancesInput): { initial: Decimal; final: Decimal } {
  const bank = new Decimal(input.bankBalance);
  const upToCut = input.movements.filter((m) => m.date <= input.cutDate);
  const afterCut = input.movements.filter((m) => m.date > input.cutDate);
  return {
    initial: bank.minus(sum(upToCut)).plus(input.fixedDepositsTotal),
    final: bank.plus(sum(afterCut)),
  };
}
