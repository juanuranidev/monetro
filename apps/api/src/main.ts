import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './app.setup.js';
import { env } from './config/env.js';
import { serveWeb } from './serve-web.js';

const app = await NestFactory.create<NestExpressApplication>(AppModule);
setupApp(app);
if (env.WEB_DIR) serveWeb(app, env.WEB_DIR);
await app.listen(env.PORT);
