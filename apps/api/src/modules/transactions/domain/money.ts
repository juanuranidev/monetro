import type { Currency } from '@monetro/shared';
import { Decimal } from 'decimal.js';
import { DomainError } from '../../../common/domain-error.js';

/** Monto positivo con moneda. Entra en numeric(20,4): hasta 16 enteros y 4 decimales. */
export class Money {
  private constructor(
    readonly amount: Decimal,
    readonly currency: Currency,
  ) {}

  static of(amount: string, currency: Currency) {
    const value = new Decimal(amount);
    if (!value.isFinite() || value.lte(0)) {
      throw new DomainError('VALIDATION_ERROR', 'El monto tiene que ser mayor a 0');
    }
    if (value.decimalPlaces() > 4 || value.trunc().toFixed().length > 16) {
      throw new DomainError('VALIDATION_ERROR', 'El monto tiene demasiados dígitos');
    }
    return new Money(value, currency);
  }

  /** Formato para la columna numeric(20,4). */
  toString() {
    return this.amount.toFixed(4);
  }
}
