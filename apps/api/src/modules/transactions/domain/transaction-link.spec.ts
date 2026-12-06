import { describe, expect, it } from 'vitest';
import { Transaction } from './transaction.js';

const account = (accountId: string) =>
  ({ accountId, creditCardId: null, currency: 'ARS' }) as never;

const make = (accountId: string) =>
  Transaction.create(
    {
      userId: 'user',
      type: 'expense',
      amount: '100',
      currency: 'ARS',
      description: 'Retiro',
      occurredAt: new Date('2026-12-01T12:00:00-03:00'),
      categoryId: null,
      status: 'confirmed',
      source: 'manual',
      excludeFromStats: false,
    } as never,
    account(accountId),
  );

describe('vínculo de transferencia', () => {
  it('vincular deja la pata fuera de estadísticas y guarda el id', () => {
    const tx = make('acc-1');
    expect(tx.snapshot.transferLinkId).toBeNull();
    tx.linkTransfer('link-1');
    expect(tx.snapshot.transferLinkId).toBe('link-1');
    expect(tx.snapshot.excludeFromStats).toBe(true);
  });

  it('no se vincula dos veces', () => {
    const tx = make('acc-1');
    tx.linkTransfer('link-1');
    expect(() => tx.linkTransfer('link-2')).toThrow();
  });

  it('desvincular quita el id y no cambia la exclusión', () => {
    const tx = make('acc-1');
    tx.linkTransfer('link-1');
    tx.unlinkTransfer();
    expect(tx.snapshot.transferLinkId).toBeNull();
    expect(tx.snapshot.excludeFromStats).toBe(true);
  });
});
