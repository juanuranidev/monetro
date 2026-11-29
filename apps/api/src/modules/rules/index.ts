import { Module } from '@nestjs/common';
import { CategoriesModule } from '../categories/index.js';
import { RulesApi } from './rules.api.js';
import { RulesController } from './rules.controller.js';

@Module({
  imports: [CategoriesModule],
  controllers: [RulesController],
  providers: [RulesApi],
  exports: [RulesApi],
})
export class RulesModule {}

export { RulesApi } from './rules.api.js';
export type { RuleEffects, RuleSubject } from './domain/engine.js';
