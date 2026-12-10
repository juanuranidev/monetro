import { Module } from '@nestjs/common';
import { InflationApi } from './inflation.api.js';

@Module({ providers: [InflationApi], exports: [InflationApi] })
export class InflationModule {}
