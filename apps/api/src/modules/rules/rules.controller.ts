import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put } from '@nestjs/common';
import {
  reorderRulesSchema,
  type RuleInput,
  ruleInputSchema,
  type UpdateRuleInput,
  updateRuleSchema,
} from '@monetro/shared';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { RulesApi } from './rules.api.js';

const idSchema = z.uuid();

@Controller('rules')
export class RulesController {
  constructor(private readonly rules: RulesApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.rules.list(userId);
  }

  @Post()
  create(@UserId() userId: string, @Body({ schema: ruleInputSchema }) body: RuleInput) {
    return this.rules.create(userId, body);
  }

  @Put('order')
  reorder(@UserId() userId: string, @Body({ schema: reorderRulesSchema }) body: { ids: string[] }) {
    return this.rules.reorder(userId, body.ids);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateRuleSchema }) body: UpdateRuleInput,
  ) {
    return this.rules.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.rules.remove(userId, id);
  }
}
