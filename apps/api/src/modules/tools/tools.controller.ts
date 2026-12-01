import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import {
  type SimulateCompoundInterestInput,
  simulateCompoundInterestSchema,
} from '@monetro/shared';
import { simulateCompoundInterest } from './domain/compound-interest.js';

/** Herramientas de cálculo. No leen ni escriben la base: solo calculan con lo que se manda. */
@Controller('tools')
export class ToolsController {
  @Post('compound-interest')
  @HttpCode(200)
  compoundInterest(
    @Body({ schema: simulateCompoundInterestSchema }) body: SimulateCompoundInterestInput,
  ) {
    return simulateCompoundInterest(body);
  }
}
