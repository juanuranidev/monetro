# Monetro

App open source (MIT) de finanzas personales: registro de gastos e ingresos. Cada persona la instala en su máquina o en su servidor con Docker Compose. Es multiusuario (por ejemplo, una familia en la misma instalación).

**Función principal del MVP:** leer el mail del usuario por IMAP, detectar los avisos de **Banco Santander** (consumos con tarjeta y transferencias) y crear la transacción automáticamente. El parseo es solo con plantillas, sin IA.

**Fuera del MVP:** inversiones, brokers, cripto y "Patrimonio AR".

## Entorno

Node ≥22. En esta máquina el `pnpm` del PATH corre con Node 20.9 y no instala los paquetes nativos (rolldown, oxlint), así que hay que usar `corepack pnpm …`.

Desarrollo:
- `docker compose up -d` levanta Postgres 17 (usuario, clave y base: `monetro`).
- `apps/api/.env` sale de `.env.example` y se lee al arrancar. Las variables del entorno tienen prioridad.
- `corepack pnpm dev` levanta todo. La API escucha en `:3000/api` y `GET /api/health` consulta la base.
- Migraciones: `corepack pnpm --filter @monetro/api db:generate` y `db:migrate`. Los schemas viven en `src/modules/*/infrastructure/*.schema.ts`, uno por módulo.

## Skills del proyecto

- `.claude/skills/ponytail`: usarla en todo el trabajo de código. Pide el cambio más chico que resuelva la tarea completa.
- `.claude/skills/dashboard-design`: usarla para el dashboard y cualquier pantalla con números (KPIs, gráficos, rankings, comparaciones, QA con capturas).
- `.claude/skills/shadcn` (la oficial): para agregar, buscar y componer componentes. Usar `corepack pnpm dlx shadcn@latest`.
- `.claude/skills/frontend-design` (la oficial de Anthropic): para pantallas nuevas que no son de datos (login, onboarding).
- La dirección visual está fijada en la sección Diseño y manda sobre las tres skills.

## Diseño

- shadcn/ui (base Radix, preset Nova): sidebar colapsable con las cuentas y sus saldos siempre a la vista, buscador ⌘K, skeletons, toasts (`sonner`) y estados vacíos con una acción.
- Tokens en `apps/web/src/index.css`: neutros (página `#f8f8f6` / `#0b0b0d`, cards blancas o `#141417`, líneas finas con alpha) y **un solo color con significado**: esmeralda (`primary`, `positive`) para la marca y el dinero que entra, rosa (`negative`) para lo que sale o empeora y ámbar (`warning`) para lo pendiente. Oscuro por defecto, con cambio a claro guardado en `localStorage`.
- Dashboard: franja de KPIs donde el elegido maneja el gráfico, comparación contra el mes anterior hasta el mismo día (`Delta`, con `invert` en gastos), "—" cuando no hay datos y explicaciones en tooltips, no en oraciones.
- **Geist** (`@fontsource-variable/geist`, sin Google Fonts), base de 14 px, números tabulares. Los montos destacados usan `<Money>` (NumberFlow).
- Cuentas y categorías tienen emoji (`EmojiPicker` con una lista curada, sin descargas externas).
- Altas y ediciones abren un diálogo global (`useOpenDialog`), que se usa desde las páginas, la sidebar y el buscador.
- Íconos: lucide. Radio base 8 px.

## Casos de uso del MVP

| Módulo | Alcance |
|---|---|
| Auth | Registro y login con email y contraseña. |
| Usuario | Ver perfil. Configuración: crear la transacción importada directo o dejarla pendiente. |
| Cuentas | CRUD completo, con borrado. |
| Tarjetas de crédito | CRUD completo, marcas y niveles. |
| Categorías | CRUD completo. |
| Monedas | Catálogo. El dashboard convierte todo a una moneda (por ejemplo, USD) con el dólar de Ámbito (`https://mercados.ambito.com/dolarnacion//variacion`). |
| Reglas | Condiciones + acciones, con prioridad configurable y aplicables a las transacciones que ya existen (ver Reglas). |
| Tipos de transacción | `income` / `expense`. |
| Transacciones | CRUD completo, con borrado. Origen: `manual` o `email`. Estado: `confirmed` o `pending_review`. |
| Importación por mail | IMAP + contraseña de aplicación de Gmail. Polling periódico, filtro por remitente de Santander, parser por plantilla y aplicación de reglas. Deduplicación por `Message-ID`. |
| Dashboard | Cards reordenables y redimensionables. Filtros globales: moneda y rango de fechas. |
| Administración | Solo un seed interno de catálogos al arrancar. Nunca como endpoint. |

**Contraseña de aplicación de Gmail:**
- Requiere tener activa la verificación en dos pasos.
- Se genera en `myaccount.google.com/apppasswords`.
- Se usa con `imap.gmail.com:993` (SSL).
- No sirve para cuentas de Google Workspace.
- Monetro la guarda cifrada con AES-256-GCM, con la clave definida en `.env`.

## Stack

| Capa | Elección |
|---|---|
| Monorepo | pnpm workspaces + Turborepo: `apps/api`, `apps/web`, `packages/shared` |
| Backend | NestJS + Drizzle + Postgres, Swagger |
| Jobs | pg-boss (cola sobre el mismo Postgres): `poll-mailbox`, `parse-bank-email`, `fetch-dollar-rate`, outbox |
| Mail | imapflow + mailparser |
| Frontend | React + Vite SPA, TanStack Router, Query y Table |
| UI | shadcn/ui + Tailwind 4, Recharts (shadcn charts), Motion, lucide-react |
| Dashboard grid | react-grid-layout v2 |
| Validación | Zod en `packages/shared` (nestjs-zod en la API), React Hook Form en la web |
| Fechas | date-fns + @date-fns/tz (`America/Argentina/Buenos_Aires`) |
| Dinero | `numeric(20,4)` + decimal.js. Nunca floats. **El tipo manda y el monto siempre es positivo.** |
| Auth | Argon2id. Access token corto + refresh token en cookie httpOnly (la web y la API en el mismo origen). |
| IDs | UUID v7 |
| Testing | Vitest (unit e integración) + Playwright (E2E de los flujos clave) |
| Lint | oxlint (type-aware) + Prettier |
| Deploy | Docker Compose: Postgres + un contenedor con la API, que también sirve la web |

## Arquitectura del backend: monolito modular + hexagonal

- Cada módulo (`apps/api/src/modules/<x>`) tiene capas internas: domain, application e infrastructure.
- **Solo exporta lo que está en su `index.ts`**: una clase `XxxApi`, su módulo de Nest y sus eventos. Está prohibido importar el dominio, los repos o las tablas de otro módulo. oxlint lo controla con `no-restricted-imports` en `apps/api/.oxlintrc.json`; los patrones cubren archivos de hasta dos niveles dentro del módulo, así que si se agrega un nivel más hay que sumar otro override.
- Lo transversal vive en `src/common`: `DomainError`, el filtro de errores y los decorators `@Public()` y `@UserId()`.
- Validación: Zod nativo de Nest 12, con `@Body({ schema })` y los schemas de `@monetro/shared`. Errores: `{ error: { code, message, issues? } }` (`ApiError` en shared).
- Auth: todas las rutas piden `Authorization: Bearer <access token>` (JWT de 15 min), salvo las marcadas con `@Public()`. El refresh token va en una cookie httpOnly en `/api/auth`, se rota en cada uso y se guarda hasheado en `sessions`; si se reusa uno viejo, se cierran todas las sesiones del usuario.
- Cada módulo es dueño de sus tablas.
- Las dependencias van en un solo sentido: `mail-ingestion → transactions → accounts / categories / rules`. Los ciclos se rompen con eventos. Por ejemplo, `accounts` escucha `TransactionCreated` para marcar `hasMovements`.
- `reporting` es un módulo de solo lectura: hace queries SQL directas de agregación sobre todas las tablas para el dashboard. No hay CQRS ni proyecciones.
- **Entidades ricas + value objects** (Money, Currency, Email, …). Las entidades validan sus propias invariantes. Por ejemplo, `Account.assertCanPost()`.
- **Eventos de dominio + outbox**: los eventos se guardan en la misma transacción de base de datos y se procesan con pg-boss.
- **Excepciones de dominio tipadas**, que un filtro global traduce a HTTP con un formato de error único.
- **Parsers de bancos como adaptadores**: `canParse(mail)` y `parse(mail) → ParsedTransaction`. Va una carpeta por banco, con fixtures `.eml` y tests.
- La cotización del dólar se guarda solo en memoria: se pide al arrancar y una vez por día, y la conversión usa la cotización actual.
- Soft delete en todas las entidades.

**Frontend:** organizado por features (`features/accounts`, `features/transactions`, …). El dominio vive solo en la API.

**`packages/shared`:** solo contratos. Incluye schemas Zod, tipos de respuesta, keys de catálogos, códigos de error y utilidades puras.

## Modelo

- Los catálogos fijos (monedas ARS/USD, marcas y niveles de tarjeta, tipos, estados y textos visibles en `LABELS`) viven en `@monetro/shared`, no en la base. Cada usuario recibe sus categorías por defecto (`DEFAULT_CATEGORIES`) al registrarse.
- Cuenta: tiene moneda fija (no se edita) y saldo inicial. Su saldo lo calcula `reporting`: saldo inicial + ingresos − gastos confirmados **sin tarjeta**.
- Tarjeta: pertenece a una cuenta. Sus consumos pueden ser en ARS o USD y no mueven el saldo de la cuenta hasta que se paga el resumen.
- Movimiento sin tarjeta: tiene que estar en la moneda de la cuenta (`CURRENCY_MISMATCH`). Las altas manuales quedan `confirmed`/`manual`.
- Schemas de edición: se arman con los campos sin `.default()`, porque `.partial()` de Zod 4 igual aplica los defaults y un PATCH pisaría valores.
- Las migraciones corren dentro de un advisory lock de Postgres, así dos procesos no migran a la vez.

## Reglas

- Cada regla tiene **condiciones** (campo, operador, valor; por ejemplo, la descripción contiene "UBER") y **acciones** (asignar categoría, excluir de estadísticas, …). Esto unifica la categorización y la exclusión.
- La **prioridad** es configurable por el usuario: se evalúan en orden y la primera acción de cada tipo gana.
- Se pueden **aplicar a las transacciones existentes**, a pedido del usuario.
- Se aplican al crear y al editar transacciones, sean manuales o importadas.
- `excludeFromStats` lo respeta el dashboard.

## Dashboard

- Cada card guarda `{cardKey, x, y, w, h}` con react-grid-layout v2. La disposición se guarda **en el backend, por usuario**.
- El modo edición trabaja sobre un **borrador**, con Guardar y Cancelar. Agregar, quitar y restablecer modifican el borrador. Las cards tiemblan con Motion.
- El diálogo "Agregar" muestra el catálogo agrupado por categoría, con vista previa de cada card.
- En celular: una sola columna y reordenar con flechas.
- Catálogo inicial:
  - Ingresos, gastos y neto
  - Ingresos Pro y Gastos Pro
  - Flujo de efectivo (con datos reales)
  - Transacciones recientes
  - Pendientes de revisar
  - Balance histórico
  - Gastos e ingresos por categoría
  - Actividad (heatmap)
  - Consumo por tarjeta vs. límite

## Pendiente

- Mails reales de Santander en `.eml`: 2 o 3 de cada tipo (consumo con tarjeta, transferencia enviada, transferencia recibida), con los datos personales tapados. Van como fixtures del parser.
