import { Injectable } from '@nestjs/common';
import { DomainError } from '../../common/domain-error.js';
import { AccountsApi } from '../accounts/index.js';
import { MailIngestionApi } from '../mail-ingestion/index.js';
import { MercadoPagoApi } from '../mercadopago/index.js';
import { FixedDepositsApi } from '../fixed-deposits/index.js';
import { TransactionsApi } from '../transactions/index.js';

/**
 * Borrado de una cuenta, igual para todas: si una integración la usa (Mercado Pago o una casilla
 * de mail), se desconecta antes. Después se borran sus movimientos y sus tarjetas, así no queda nada
 * apuntando a una cuenta borrada.
 */
@Injectable()
export class AccountRemovalService {
  constructor(
    private readonly accounts: AccountsApi,
    private readonly mercadopago: MercadoPagoApi,
    private readonly mail: MailIngestionApi,
    private readonly transactions: TransactionsApi,
    private readonly fixedDeposits: FixedDepositsApi,
  ) {}

  /** Qué se va a desconectar al borrar la cuenta. Sin cambios: se usa para el diálogo de confirmación. */
  async preview(userId: string, accountId: string) {
    await this.assertOwned(userId, accountId);
    const [mercadopago, mailboxes] = await Promise.all([
      this.mercadopago.isConnectedTo(userId, accountId),
      this.mail.mailboxesForAccount(userId, accountId),
    ]);
    return { mercadopago, mailboxes: mailboxes.map((m) => m.email) };
  }

  private async assertOwned(userId: string, accountId: string) {
    const exists = (await this.accounts.listAccounts(userId)).some((a) => a.id === accountId);
    if (!exists) throw new DomainError('NOT_FOUND', 'Cuenta no encontrada');
  }

  async remove(userId: string, accountId: string) {
    await this.assertOwned(userId, accountId);

    await this.mail.removeMailboxesForAccount(userId, accountId);
    const removedWithMercadoPago = await this.mercadopago.removeIfConnectedTo(userId, accountId);
    if (!removedWithMercadoPago) {
      await this.fixedDeposits.removeOfAccount(userId, accountId);
      await this.transactions.removeOfAccount(userId, accountId);
      await this.accounts.deleteAccount(userId, accountId);
    }
  }
}
