import type {
  AppliedRule,
  Currency,
  TransactionSource,
  TransactionStatus,
  TransactionType,
} from '@monetro/shared';
import { v7 as uuidv7 } from 'uuid';
import { DomainError } from '../../../common/domain-error.js';
import type { PostableAccount } from '../../accounts/index.js';
import { Money } from './money.js';

export interface TransactionProps {
  id: string;
  userId: string;
  type: TransactionType;
  money: Money;
  description: string;
  occurredAt: Date;
  accountId: string;
  creditCardId: string | null;
  categoryId: string | null;
  status: TransactionStatus;
  source: TransactionSource;
  excludeFromStats: boolean;
  appliedRules: AppliedRule[];
  transferLinkId: string | null;
}

export type TransactionChanges = Partial<{
  type: TransactionType;
  amount: string;
  currency: Currency;
  description: string;
  occurredAt: Date;
  categoryId: string | null;
  status: TransactionStatus;
  excludeFromStats: boolean;
}>;

export class Transaction {
  private constructor(private props: TransactionProps) {}

  static create(
    input: Omit<
      TransactionProps,
      'id' | 'money' | 'accountId' | 'creditCardId' | 'appliedRules' | 'transferLinkId'
    > & {
      amount: string;
      currency: Currency;
      appliedRules?: AppliedRule[];
    },
    account: PostableAccount,
  ) {
    const { amount, currency, appliedRules = [], ...rest } = input;
    const tx = new Transaction({
      ...rest,
      appliedRules,
      transferLinkId: null,
      id: uuidv7(),
      money: Money.of(amount, currency),
      accountId: account.accountId,
      creditCardId: account.creditCardId,
    });
    tx.assertCurrency(account.currency);
    return tx;
  }

  static restore(props: TransactionProps) {
    return new Transaction(props);
  }

  /** Aplica cambios. Si cambia la cuenta o la tarjeta, llega el nuevo `account` validado. */
  update(changes: TransactionChanges, account: PostableAccount) {
    const { amount, currency, ...rest } = changes;
    this.props = {
      ...this.props,
      ...rest,
      money: Money.of(amount ?? this.props.money.toString(), currency ?? this.props.money.currency),
      accountId: account.accountId,
      creditCardId: account.creditCardId,
    };
    this.assertCurrency(account.currency);
  }

  /** Une esta pata con la otra de una transferencia entre cuentas propias: no cuentan en estadísticas. */
  linkTransfer(linkId: string) {
    if (this.props.transferLinkId) throw new DomainError('VALIDATION_ERROR', 'Ya está vinculado');
    this.props = { ...this.props, transferLinkId: linkId, excludeFromStats: true };
  }

  unlinkTransfer() {
    this.props = { ...this.props, transferLinkId: null };
  }

  get snapshot(): Readonly<TransactionProps> {
    return this.props;
  }

  /** Sin tarjeta, el movimiento es de la cuenta y va en su moneda. Con tarjeta puede ser en pesos o dólares. */
  private assertCurrency(accountCurrency: Currency) {
    if (!this.props.creditCardId && this.props.money.currency !== accountCurrency) {
      throw new DomainError(
        'CURRENCY_MISMATCH',
        `La cuenta es en ${accountCurrency}: el movimiento tiene que ser en esa moneda`,
      );
    }
  }
}
