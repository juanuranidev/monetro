import { Module } from '@nestjs/common';
import { BanksApi } from './banks.api.js';
import { BanksController } from './banks.controller.js';

@Module({
  controllers: [BanksController],
  providers: [BanksApi],
  exports: [BanksApi],
})
export class BanksModule {}
