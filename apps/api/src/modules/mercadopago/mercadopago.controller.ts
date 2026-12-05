import { Body, Controller, Delete, Get, HttpCode, Post, Query } from '@nestjs/common';
import {
  type ConnectMercadoPagoInput,
  connectMercadoPagoSchema,
  type MercadoPagoDisconnectQuery,
  mercadoPagoDisconnectQuerySchema,
  type MercadoPagoPaymentsQuery,
  mercadoPagoPaymentsQuerySchema,
} from '@monetro/shared';
import { Throttle } from '@nestjs/throttler';
import { UserId } from '../../common/user-id.decorator.js';
import { MercadoPagoService } from './mercadopago.service.js';

@Controller('mercadopago')
export class MercadoPagoController {
  constructor(private readonly mercadopago: MercadoPagoService) {}

  @Get('payments')
  payments(
    @UserId() userId: string,
    @Query({ schema: mercadoPagoPaymentsQuerySchema }) query: MercadoPagoPaymentsQuery,
  ) {
    return this.mercadopago.payments(userId, query);
  }

  @Get('connection')
  get(@UserId() userId: string) {
    return this.mercadopago.get(userId);
  }

  // Cada intento prueba el token contra Mercado Pago: se limita igual que el login de Gmail.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('connection')
  connect(
    @UserId() userId: string,
    @Body({ schema: connectMercadoPagoSchema }) body: ConnectMercadoPagoInput,
  ) {
    return this.mercadopago.connect(userId, body);
  }

  @Delete('connection')
  @HttpCode(204)
  disconnect(
    @UserId() userId: string,
    @Query({ schema: mercadoPagoDisconnectQuerySchema }) query: MercadoPagoDisconnectQuery,
  ) {
    return this.mercadopago.disconnect(userId, query.deleteAccount);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('connection/sync')
  @HttpCode(202)
  sync(@UserId() userId: string) {
    return this.mercadopago.requestSync(userId);
  }
}
