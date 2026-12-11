import { describe, expect, it } from 'vitest';
import { DomainError } from '../../../common/domain-error.js';
import { readSantanderStatement } from './santander-statement.js';

// Texto inventado con el mismo orden que el resumen real (datos ficticios).
const STATEMENT = `Mi resumen de cuenta  Período de movimientos
JUAN PEREZ
CUIL: 20-12345678-9
CBU: 0720000000000000000001
Cuenta 000-123456/7
Saldo total al 26/11/26 *
Total en pesos Total en dólares
$ 1.234.567,89  U$S 0,00
Banco Santander Argentina S.A. es una sociedad anónima.
Inversiones  Período de movimientos
Plazos Fijos
Inicio Cierre Plazo Número T.N.A TEA/TEM* Monto Intereses Impuestos A cobrar
13/11/26 15/11/27 365 12345-678 25,00% 22,33% $ 1.000.000,00 $ 250.000,00 $ 0,00 $ 1.250.000,00
  365  12345-678`;

describe('readSantanderStatement', () => {
  it('lee CBU, cuenta, saldo y plazos fijos', () => {
    const st = readSantanderStatement(STATEMENT);
    expect(st.cbu).toBe('0720000000000000000001');
    expect(st.accountNumber).toBe('000-123456/7');
    expect(st.balance).toBe('1234567.8900');
    expect(st.balanceUsd).toBe('0.0000');
    expect(st.cutDate).toBe('2026-11-26');
    expect(st.fixedDeposits).toEqual([
      {
        startDate: '2026-11-13',
        maturityDate: '2027-11-15',
        principal: '1000000.0000',
        tna: '25.0000',
        number: '12345-678',
      },
    ]);
  });

  it('lee el saldo en dólares', () => {
    const st = readSantanderStatement(STATEMENT.replace('U$S 0,00', 'U$S 1.250,50'));
    expect(st.balanceUsd).toBe('1250.5000');
    expect(st.balance).toBe('1234567.8900');
  });

  it('acepta saldo negativo', () => {
    const st = readSantanderStatement(STATEMENT.replace('$ 1.234.567,89', '-$ 500,00'));
    expect(st.balance).toBe('-500.0000');
  });

  it('sin plazos fijos devuelve una lista vacía', () => {
    const text = STATEMENT.split('Inversiones')[0]!;
    expect(readSantanderStatement(text).fixedDeposits).toEqual([]);
  });

  it('rechaza un PDF que no es de Santander', () => {
    expect(() => readSantanderStatement('Otro banco\nCBU: 0720000000000000000001')).toThrow(
      DomainError,
    );
  });

  it('rechaza un plazo con vencimiento anterior al inicio', () => {
    const bad = STATEMENT.replace('15/11/27', '01/01/26');
    expect(() => readSantanderStatement(bad)).toThrow(DomainError);
  });
});
