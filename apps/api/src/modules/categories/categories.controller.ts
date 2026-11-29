import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  type CategoryInput,
  categoryInputSchema,
  type UpdateCategoryInput,
  updateCategorySchema,
} from '@monetro/shared';
import { z } from 'zod';
import { UserId } from '../../common/user-id.decorator.js';
import { CategoriesApi } from './categories.api.js';

const idSchema = z.uuid();

@Controller('categories')
export class CategoriesController {
  constructor(private readonly categories: CategoriesApi) {}

  @Get()
  list(@UserId() userId: string) {
    return this.categories.list(userId);
  }

  @Post()
  create(@UserId() userId: string, @Body({ schema: categoryInputSchema }) body: CategoryInput) {
    return this.categories.create(userId, body);
  }

  @Patch(':id')
  update(
    @UserId() userId: string,
    @Param('id', { schema: idSchema }) id: string,
    @Body({ schema: updateCategorySchema }) body: UpdateCategoryInput,
  ) {
    return this.categories.update(userId, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  remove(@UserId() userId: string, @Param('id', { schema: idSchema }) id: string) {
    return this.categories.remove(userId, id);
  }
}
