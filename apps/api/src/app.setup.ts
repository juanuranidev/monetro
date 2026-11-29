import {
  BadRequestException,
  type INestApplication,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import cookieParser from 'cookie-parser';
import { ErrorsFilter } from './common/errors.filter.js';

/** Configuración compartida por `main.ts` y los tests de integración. */
export function setupApp(app: INestApplication) {
  app.setGlobalPrefix('api');
  app.use(cookieParser());
  app.useGlobalFilters(new ErrorsFilter());
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      exceptionFactory: (issues) =>
        new BadRequestException({
          message: 'Datos inválidos',
          issues: issues.map((i) => ({
            path: (i.path ?? []).map((p) => (typeof p === 'object' ? p.key : p)).join('.'),
            message: i.message,
          })),
        }),
    }),
  );
  app.enableShutdownHooks();
}
