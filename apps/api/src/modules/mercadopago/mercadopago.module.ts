import { Module } from '@nestjs/common';
import { AccountsModule } from '../accounts/index.js';
import { BanksModule } from '../banks/index.js';
import { FixedDepositsModule } from '../fixed-deposits/index.js';
import { TransactionsModule } from '../transactions/index.js';
import { UsersModule } from '../users/index.js';
import { MercadoPagoApi } from './mercadopago.api.js';
import { MercadoPagoController } from './mercadopago.controller.js';
import { MercadoPagoService } from './mercadopago.service.js';
import { MERCADOPAGO_CLIENT, mercadoPagoHttpClient } from './infrastructure/client.js';

@Module({
  imports: [AccountsModule, BanksModule, TransactionsModule, UsersModule, FixedDepositsModule],
  controllers: [MercadoPagoController],
  providers: [
    MercadoPagoService,
    MercadoPagoApi,
    { provide: MERCADOPAGO_CLIENT, useValue: mercadoPagoHttpClient },
  ],
  exports: [MercadoPagoApi],
})
export class MercadoPagoModule {}
