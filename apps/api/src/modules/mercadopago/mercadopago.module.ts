import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { BanksModule } from '../banks/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { UsersModule } from '../users/index.js';
import { MercadoPagoController } from './mercadopago.controller.js';
import { MercadoPagoService } from './mercadopago.service.js';
import { MERCADOPAGO_CLIENT, mercadoPagoHttpClient } from './infrastructure/client.js';

@Module({
  imports: [AccountsModule, BanksModule, TransactionsModule, UsersModule],
  controllers: [MercadoPagoController],
  providers: [
    MercadoPagoService,
    { provide: MERCADOPAGO_CLIENT, useValue: mercadoPagoHttpClient },
  ],
})
export class MercadoPagoModule {}
