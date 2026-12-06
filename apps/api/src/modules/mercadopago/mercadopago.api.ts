import { Injectable } from '@nestjs/common';
import { MercadoPagoService } from './mercadopago.service.js';

/** Lo que otros módulos pueden pedirle a Mercado Pago. */
@Injectable()
export class MercadoPagoApi {
  constructor(private readonly mercadopago: MercadoPagoService) {}

  /** Si la cuenta es la de la conexión activa de Mercado Pago. */
  async isConnectedTo(userId: string, accountId: string): Promise<boolean> {
    return (await this.mercadopago.connectedAccountId(userId)) === accountId;
  }

  /**
   * Si la cuenta es la de la conexión activa, la desconecta y borra la cuenta y el historial de pagos.
   * Devuelve false si esa cuenta no tiene conexión de Mercado Pago.
   */
  async removeIfConnectedTo(userId: string, accountId: string): Promise<boolean> {
    if ((await this.mercadopago.connectedAccountId(userId)) !== accountId) return false;
    await this.mercadopago.disconnect(userId, true);
    return true;
  }
}
