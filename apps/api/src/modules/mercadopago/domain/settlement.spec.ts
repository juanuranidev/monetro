import { describe, expect, it } from 'vitest';
import {
  classifySettlementRow,
  parseSettlementCsv,
  type SettlementRow,
} from './settlement.js';

const ME = '900001';
const OTHER = '900002';

const CSV = [
  'SOURCE_ID;PAYMENT_METHOD_TYPE;TRANSACTION_TYPE;TRANSACTION_AMOUNT;TRANSACTION_DATE;FEE_AMOUNT;SETTLEMENT_DATE;REAL_AMOUNT;TAXES_AMOUNT;BUSINESS_UNIT;SUB_UNIT;MONEY_RELEASE_DATE',
  '192107996001;;PAYOUTS;-170000.00;2026-12-04T00:39:59.000-03:00;0.00;2026-12-04T00:39:59.000-03:00;-170000.00;0.00;;;',
  '192111301547;bank_transfer;SETTLEMENT;170000.00;2026-12-04T00:39:55.000-03:00;0.00;2026-12-04T00:39:57.000-03:00;170000.00;0.00;;;2026-12-04T00:39:57.000-03:00',
  '193232369090;available_money;SETTLEMENT;-18650.00;2026-12-04T00:38:51.000-03:00;0.00;2026-12-04T00:38:52.000-03:00;-18650.00;0.00;;;',
  '1754196729734;;SETTLEMENT;6.04;2026-12-04T04:34:30.000-03:00;0.00;2026-12-04T04:34:30.000-03:00;6.04;0.00;;;',
  '',
].join('\n');

const row = (over: Partial<SettlementRow>): SettlementRow => ({
  key: '1:SETTLEMENT',
  sourceId: '1',
  transactionType: 'SETTLEMENT',
  paymentMethod: 'available_money',
  amount: 100,
  date: new Date('2026-12-04T00:00:00-03:00'),
  ...over,
});

describe('parseSettlementCsv', () => {
  it('lee cada línea con su monto con signo y clave de deduplicación', () => {
    const rows = parseSettlementCsv(CSV);
    expect(rows).toHaveLength(4);
    expect(rows[0]).toMatchObject({
      key: '192107996001:PAYOUTS',
      transactionType: 'PAYOUTS',
      paymentMethod: '',
      amount: -170000,
    });
    expect(rows[1]).toMatchObject({ paymentMethod: 'bank_transfer', amount: 170000 });
    expect(rows[2]!.amount).toBe(-18650);
  });

  it('avisa si el archivo no tiene las columnas esperadas', () => {
    expect(() => parseSettlementCsv('OTRA;COSA\n1;2')).toThrow('columnas esperadas');
  });

  it('un archivo sin líneas no trae movimientos', () => {
    expect(parseSettlementCsv('SOURCE_ID;TRANSACTION_TYPE;TRANSACTION_AMOUNT;TRANSACTION_DATE')).toEqual([]);
  });
});

describe('classifySettlementRow', () => {
  it('un retiro es gasto', () => {
    const v = classifySettlementRow(
      row({ transactionType: 'PAYOUTS', paymentMethod: '', amount: -31306.3 }),
      ME,
      null,
    );
    expect(v).toMatchObject({ action: 'import', type: 'expense', amount: '31306.3000', excludeFromStats: false });
  });

  it('un gasto con saldo de Mercado Pago es gasto', () => {
    const v = classifySettlementRow(row({ amount: -18650 }), ME, null);
    expect(v).toMatchObject({ type: 'expense', amount: '18650.0000', description: 'Movimiento por saldo de Mercado Pago' });
  });

  it('una carga de saldo propia (banco → Mercado Pago de la misma persona) no cuenta en estadísticas', () => {
    const v = classifySettlementRow(
      row({ paymentMethod: 'bank_transfer', amount: 18650 }),
      ME,
      { collectorId: ME, payerId: ME },
    );
    expect(v).toMatchObject({ type: 'income', excludeFromStats: true });
  });

  it('una transferencia que te hace otra persona es ingreso que sí cuenta', () => {
    const v = classifySettlementRow(
      row({ paymentMethod: 'bank_transfer', amount: 450000 }),
      ME,
      { collectorId: ME, payerId: OTHER },
    );
    expect(v).toMatchObject({ type: 'income', excludeFromStats: false, amount: '450000.0000' });
  });

  it('un ingreso por transferencia sin detalle se trata como ingreso', () => {
    const v = classifySettlementRow(row({ paymentMethod: 'bank_transfer', amount: 50 }), ME, null);
    expect(v).toMatchObject({ type: 'income', excludeFromStats: false });
  });

  it('montos cero se ignoran', () => {
    expect(classifySettlementRow(row({ amount: 0 }), ME, null).action).toBe('ignore');
  });
});
