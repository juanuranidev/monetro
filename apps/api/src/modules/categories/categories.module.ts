import { Module } from '@nestjs/common';
import { CategoriesApi } from './categories.api.js';
import { CategoriesController } from './categories.controller.js';

@Module({
  controllers: [CategoriesController],
  providers: [CategoriesApi],
  exports: [CategoriesApi],
})
export class CategoriesModule {}
