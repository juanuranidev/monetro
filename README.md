# Monetro

App open source (MIT) de finanzas personales para registrar gastos e ingresos. Cada persona la instala en su propia máquina o servidor con Docker Compose. Es multiusuario, así que una familia puede compartir la misma instalación.

> Monetro todavía está en desarrollo y no tiene una primera versión publicada. Este README se va completando a medida que avanza el proyecto.

## Qué hace

- Cuentas (bancarias, billeteras, efectivo) con saldo inicial y moneda fija.
- Tarjetas de crédito asociadas a una cuenta, con sus consumos en ARS o USD.
- Ingresos y gastos, categorías, reglas que completan o corrigen movimientos y transferencias entre cuentas.
- Dashboard con cards reordenables, filtros por moneda y rango de fechas, y conversión a USD con el dólar de Ámbito.
- Importación de datos:
  - **Banco Santander por mail:** lee los avisos de consumos con tarjeta, anulaciones y transferencias enviadas desde una casilla de Gmail, con una contraseña de aplicación.
  - **Mercado Pago por aplicación:** trae los pagos de los últimos 90 días con el Access Token de tu propia aplicación.
  - **Resúmenes, plazos fijos y cuentas:** se importan desde archivos PDF o Excel del banco.

El parseo de los avisos es solo con plantillas, sin IA.

## Requisitos

- [Docker](https://docs.docker.com/get-docker/) con Docker Compose.
- Para desarrollo: Node.js 22 o superior, y `corepack` (viene con Node) para usar pnpm.

## Instalación con Docker Compose

1. Cloná el repositorio y entrá a la carpeta.
2. Creá un archivo `.env` junto a `docker-compose.yml`, basado en `.env.example`, con dos secretos:

   ```sh
   openssl rand -hex 32   # JWT_SECRET
   openssl rand -hex 32   # ENCRYPTION_KEY
   ```

   `ENCRYPTION_KEY` cifra las contraseñas de aplicación de los mails. Si la cambiás después, hay que volver a conectar las casillas.

3. Levantá todo:

   ```sh
   docker compose --profile app up -d --build
   ```

4. Abrí [http://localhost:3000](http://localhost:3000). La API queda en `/api` y la web se sirve desde el mismo origen. Las migraciones corren al arrancar.

Si accedés desde otra IP de la red local por HTTP plano, poné `COOKIE_SECURE=false` en el `.env`.

## Desarrollo local

1. Levantá Postgres:

   ```sh
   docker compose up -d
   ```

2. Copiá `apps/api/.env.example` a `apps/api/.env` y completá `JWT_SECRET` y `ENCRYPTION_KEY`.
3. Instalá dependencias e iniciá todo:

   ```sh
   corepack pnpm install
   corepack pnpm dev
   ```

   La API queda en `http://localhost:3000/api`. `GET /api/health` consulta la base.

Migraciones:

```sh
corepack pnpm --filter @monetro/api db:generate
corepack pnpm --filter @monetro/api db:migrate
```

Los schemas viven en `apps/api/src/modules/*/infrastructure/*.schema.ts`, uno por módulo.

> En algunas máquinas el `pnpm` del PATH corre con una versión de Node que no instala los paquetes nativos. Por eso se recomienda usar `corepack pnpm`.

## Variables de entorno

| Variable | Para qué sirve |
|---|---|
| `PORT` | Puerto de la API (por defecto `3000`). |
| `DATABASE_URL` | Conexión a Postgres. |
| `JWT_SECRET` | Firma de los tokens de acceso. |
| `ENCRYPTION_KEY` | Clave AES-256-GCM para guardar cifradas las contraseñas de aplicación y los tokens de Mercado Pago. |
| `COOKIE_SECURE` | `true` por defecto. Ponelo en `false` solo si servís Monetro por HTTP plano. |
| `JOBS_ENABLED` | Activa los jobs periódicos (sincronización de mails y de Mercado Pago). |

## Estructura del repositorio

```
apps/
  api/        Backend en NestJS + Drizzle + Postgres (monolito modular)
  web/        Frontend en React + Vite + TanStack Router y Query
packages/
  shared/     Contratos compartidos: schemas Zod, tipos, catálogos y errores
```

Cada módulo de la API tiene sus capas (domain, application, infrastructure) y solo expone lo que está en su `index.ts`. El detalle de la arquitectura, las reglas de dinero y el diseño visual está en [CLAUDE.md](CLAUDE.md) y en [apps/web/DESIGN.md](apps/web/DESIGN.md).

## Tests y calidad

```sh
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
```

## Licencia

MIT. Ver [LICENSE](LICENSE).
