import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { type SimulateFixedDepositInput, simulateFixedDepositSchema } from '@monetro/shared';
import { simulateFixedDeposit } from './domain/fixed-deposit-simulator.js';

/** Herramientas de cálculo. No leen ni escriben la base: solo calculan con lo que se manda. */
@Controller('tools')
export class ToolsController {
  @Post('fixed-deposit-simulation')
  @HttpCode(200)
  simulateFixedDeposit(
    @Body({ schema: simulateFixedDepositSchema }) body: SimulateFixedDepositInput,
  ) {
    return simulateFixedDeposit(body);
  }
}
