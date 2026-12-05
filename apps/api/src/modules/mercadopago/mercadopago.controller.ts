import { Body, Controller, Delete, Get, HttpCode, Post } from '@nestjs/common';
import { type ConnectMercadoPagoInput, connectMercadoPagoSchema } from '@monetro/shared';
import { Throttle } from '@nestjs/throttler';
import { UserId } from '../../common/user-id.decorator.js';
import { MercadoPagoService } from './mercadopago.service.js';

@Controller('mercadopago')
export class MercadoPagoController {
  constructor(private readonly mercadopago: MercadoPagoService) {}

  @Get('connection')
  get(@UserId() userId: string) {
    return this.mercadopago.get(userId);
  }

  // Cada intento prueba el token contra Mercado Pago: se limita igual que el login de Gmail.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('connection')
  connect(@UserId() userId: string, @Body({ schema: connectMercadoPagoSchema }) body: ConnectMercadoPagoInput) {
    return this.mercadopago.connect(userId, body);
  }

  @Delete('connection')
  @HttpCode(204)
  disconnect(@UserId() userId: string) {
    return this.mercadopago.disconnect(userId);
  }

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('connection/sync')
  @HttpCode(202)
  sync(@UserId() userId: string) {
    return this.mercadopago.requestSync(userId);
  }
}
