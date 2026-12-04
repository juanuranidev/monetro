import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { setupApp } from './app.setup.js';
import { env } from './config/env.js';
import { serveWeb } from './serve-web.js';

// El límite por defecto de Nest (100 kb) rechazaba la foto de perfil: viaja como data URL en JSON (hasta
// 2 MB, ~2,7 MB en base64) y el rechazo terminaba como "Error interno". Por eso el parser va a mano.
const app = await NestFactory.create<NestExpressApplication>(AppModule, { bodyParser: false });
app.useBodyParser('json', { limit: '4mb' });
app.useBodyParser('urlencoded', { limit: '4mb', extended: true });
setupApp(app);
if (env.WEB_DIR) serveWeb(app, env.WEB_DIR);
await app.listen(env.PORT);
