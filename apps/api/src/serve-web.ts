import { existsSync } from 'node:fs';
import { join } from 'node:path';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { NextFunction, Request, Response } from 'express';

/**
 * Sirve la web compilada desde el mismo origen que la API (imagen Docker). Lo que no es /api
 * y pide HTML cae en index.html para que el router de la SPA resuelva la ruta.
 * Se registra antes que las rutas de Nest, por eso /api se deja pasar explícitamente.
 */
export function serveWeb(app: NestExpressApplication, dir: string) {
  const index = join(dir, 'index.html');
  if (!existsSync(index)) throw new Error(`WEB_DIR no tiene index.html: ${dir}`);
  app.useStaticAssets(dir);
  app.use((req: Request, res: Response, next: NextFunction) => {
    const isApi = req.path === '/api' || req.path.startsWith('/api/');
    if (req.method !== 'GET' || isApi || !req.accepts('html')) return next();
    res.sendFile(index);
  });
}
