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
- Íconos: Tabler (`@tabler/icons-react`, MIT), reexportados desde `apps/web/src/components/icons.ts`. Radio base 8 px.
- Integraciones: una card por entidad con su etiqueta visible («Se conecta por aplicación», «Se conecta por mail» o «Próximamente»). Cada detalle tiene «Cómo se conecta», «Qué lee» y «Qué no lee», desde el catálogo `INTEGRATIONS` de `@monetro/shared`.
- Valores exactos de color, tipografía, espaciado, radios y motion, y la lista de patrones prohibidos: `apps/web/DESIGN.md`.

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
| Integraciones | Configuración → Integraciones: una pantalla por entidad (`/settings/integrations/:slug`). Banco Santander se conecta por mail; Mercado Pago, por aplicación; Galicia figura como próximamente. Importación por mail (IMAP + contraseña de aplicación de Gmail). Polling periódico, filtro por remitente de Santander, parser por plantilla y aplicación de reglas. Deduplicación por `Message-ID`. |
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

- Los catálogos fijos (monedas ARS/USD, marcas y niveles de tarjeta, tipos, estados y textos visibles en `LABELS`) viven en `@monetro/shared`, no en la base.
- Bancos: son la excepción. Viven en la tabla `banks`, cargada al arrancar desde `BANK_CATALOG` de `@monetro/shared`: Santander disponible (plantillas de mail y de plazos fijos), Mercado Pago disponible (sin plantilla de mail: se conecta por su API, ver Integración Mercado Pago), Galicia próximamente. Cada cuenta de banco sale de ese catálogo o de un banco propio que crea el usuario. Importar (plazos fijos y mails) solo parte de bancos con plantilla. El resumen de cuenta en PDF también trae la tarjeta de crédito (últimos 4, marca, nivel, límite y consumos del mes): al importar se busca por últimos 4 y, si no existe, se crea en la cuenta importada con sus consumos; si ya existe, no se toca. Cada usuario recibe sus categorías por defecto (`DEFAULT_CATEGORIES`) al registrarse.
- Cuenta: tiene moneda fija (no se edita) y saldo inicial. Su saldo lo calcula `reporting`: saldo inicial + ingresos − gastos confirmados **sin tarjeta**.
- Tarjeta: pertenece a una cuenta. Sus consumos pueden ser en ARS o USD y no mueven el saldo de la cuenta hasta que se paga el resumen.
- Movimiento sin tarjeta: tiene que estar en la moneda de la cuenta (`CURRENCY_MISMATCH`). Las altas manuales quedan `confirmed`/`manual`.
- Plazos fijos: el interés devengado es simple, TNA × días corridos / 365, hasta el vencimiento. La preferencia `includeAccruedInterest` (prendida por defecto) decide si el `value` de cada plazo lo suma; se aplica solo en `FixedDepositsApi`, así que todos los totales y gráficos tienen que partir de `value` y no sumar `interest` aparte.
- Schemas de edición: se arman con los campos sin `.default()`, porque `.partial()` de Zod 4 igual aplica los defaults y un PATCH pisaría valores.
- Las migraciones corren dentro de un advisory lock de Postgres, así dos procesos no migran a la vez.

## Reglas

- Cada regla tiene **condiciones** (descripción, monto, tipo, cuenta o tarjeta; combinadas con "todas" o "alguna") y **acciones** (asignar categoría, excluir de estadísticas, cambiar la descripción). El motor es una función pura en `modules/rules/domain/engine.ts`; compara textos sin mayúsculas ni tildes.
- La **prioridad** la define el usuario (`PUT /rules/order`): se evalúan en orden y, para cada tipo de acción, gana la primera regla que coincide.
- **Importados**: reciben todas las acciones. **Altas manuales**: las reglas solo completan lo vacío (no pisan la categoría elegida). **Ediciones**: no se reaplican.
- **Aplicar a existentes** (`POST /transactions/apply-rule/:ruleId`) vive en transactions para no crear un ciclo rules ↔ transactions. Ahí sí pisa categoría y descripción.
- `excludeFromStats` lo respeta el dashboard. Una cuenta excluida no aparece en ninguna card del dashboard ni en totales que se toman en cuenta (el strip y el neto diario del listado tampoco). Un movimiento excluido no suma en las cards de totales de todas las transacciones, pero sí en los saldos por cuenta.
- **Aplicar a existentes** solo toca movimientos confirmados. No marca la exclusión en movimientos con tarjeta (esos no se excluyen: solo se borran). La exclusión aplicada no se revierte al borrar o desactivar la regla.
- En el detalle de una tarjeta, la franja de totales mide consumos de tarjeta, y el neto de cada día mide la cuenta: son cosas distintas y pueden no coincidir.
- Saldos: el dashboard excluye las cuentas excluidas de su saldo histórico; el listado de saldos por cuenta (sidebar y pantalla de cuentas) las sigue mostrando.

## Importación por mail

- Santander se conecta por mail: su pantalla es `/settings/integrations/santander` (casillas, modo de importación, historial de mails). La pestaña «Importación por mail» se quitó; `?tab=importacion` redirige a esa pantalla.
- Módulo `mail-ingestion`: casillas Gmail (`imap.gmail.com:993`) con contraseña de aplicación cifrada (`common/crypto.ts`, AES-256-GCM con `ENCRYPTION_KEY`). Al conectar se prueba el login antes de guardar.
- pg-boss (`jobs/jobs.module.ts`, esquema `pgboss`): cron `poll-mailboxes` cada 5 min encola `poll-mailbox` por casilla (política `stately`: nunca dos a la vez de la misma). Con `JOBS_ENABLED=false` (tests) no arranca y "Revisar ahora" sincroniza en el momento.
- Primera sincronización: últimos 30 días. Se buscan solo los remitentes de las plantillas registradas.
- Cada mail queda en `imported_emails` (`imported` / `ignored` / `failed` con el motivo). El Message-ID se **reserva antes** de crear el movimiento (índice único por usuario), así un aviso nunca crea dos movimientos.
- Tarjeta por últimos 4 números (`AccountsApi.findCardByLastFour`); si no hay, va a la cuenta por defecto de la casilla.
- El usuario elige si lo importado queda `pending_review` (por defecto) o `confirmed` (`/users/me/settings`). Guardar un pendiente desde el formulario lo confirma.
- Plantillas en `mail-ingestion/parsers/` (`BankParser`), registradas en `parsers/index.ts`. Los tests de integración reemplazan `BANK_PARSERS` por una plantilla falsa.

## Integración Mercado Pago

- Módulo `mercadopago` (`apps/api/src/modules/mercadopago`). Se conecta por aplicación, no por mail: su pantalla es `/settings/integrations/mercado-pago` (Configuración → Integraciones). El asistente explica la instalación con dos caminos: "Lo hago yo" y "Que lo haga Claude".
- La persona pega el Access Token de **producción** de su propia app (`APP_USR-`) y su saldo actual. El token se guarda cifrado (`common/crypto.ts`) y solo se usa para leer. Solo cuentas de Argentina (`site_id` MLA).
- Monetro crea la cuenta "Mercado Pago" (banco del catálogo, ARS) y trae los últimos 90 días. Sync cada 15 min con pg-boss (`poll-mercadopago`). Deduplica por `paymentId` en `mercadopago_payments`, reservando antes de crear el movimiento.
- Trae pagos donde cobra y donde paga (`collector.id` y `payer.id`), unidos por id. `classifyPayment` (`domain/classify.ts`) decide, en orden: (1) no aprobado → ignorar; (2) moneda distinta de ARS → ignorar; (3) cobro propio a sí mismo → ingreso excluido de estadísticas; (4) cobro recibido → ingreso; (5) pago con saldo o débito → gasto; (6) pago con otro medio → ignorar (no sale del saldo de Mercado Pago); (7) lo demás → ignorar.
- Saldo inicial: `pendingBalance` guarda el saldo que escribió la persona. La primera sincronización trae todo **confirmado** y luego llama a `adjustBalance` para nivelar; después `pendingBalance` queda en null y se respeta la preferencia de importación.
- Un 401 o un 403 desactivan la conexión con un mensaje. Desconectar no borra la cuenta ni sus movimientos.
- Límite conocido: la API no deja leer el saldo real (`/users/{id}/mercadopago_account/balance` responde 403). Por eso el saldo se escribe a mano y solo se nivela una vez; las reglas 6 y 7 pueden correr el saldo después.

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

## Inflación

- Módulo `inflation` (`apps/api/src/modules/inflation`): el IPC mensual del INDEC vive solo en memoria, como el dólar. Arranca con un snapshot (`snapshot.ts`), se actualiza al iniciar y una vez por día desde `https://api.argentinadatos.com/v1/finanzas/indices/inflacion` y, si falla, conserva lo último. La API de series de datos.gob.ar quedó sin usar: dio timeout en las pruebas.
- `GET /reporting/category-inflation` (card «Categoría vs inflación»): gasto de una categoría por mes del año elegido contra lo que habría costado siguiendo el IPC desde el primer mes con gasto. Meses sin gasto o sin IPC quedan en null. Solo pesos y gastos; no cuenta lo excluido (mismas reglas que la card anual de categoría).
- El IPC se publica cerca del día 12 del mes siguiente, así que el último mes siempre queda sin comparar hasta entonces.

## Proyección de caja

- Herramienta en `/tools/cash-projection` (Herramientas), no una card. `GET /reporting/cash-projection` (`reporting/dashboard.cash-projection.ts` + `cash-projection.ts`, contrato en `@monetro/shared`): parte del saldo de hoy de las cuentas no excluidas y proyecta día a día y mes a mes hasta el fin del mes N (3, 6, 12 o 24).
- Suma el sueldo (promedio de los ingresos ARS de categoría «Salario» del año, o el escrito; cae el día que suele cobrar y el mes en curso solo si todavía no pasó) y los extras por mes (solo Salario, Bono o Aguinaldo), y resta los recurrentes impagos que la persona deja tildados (`skipRecurring` excluye ids), los resúmenes de tarjeta con lo ya consumido y «otros gastos» (prorrateado el mes en curso). No adivina consumos futuros.
- Primera versión sin plazos fijos: el saldo es solo el de las cuentas.
- Los supuestos viven en `localStorage` de la web y viajan como query params; la API no guarda nada.

## Pendiente

- Plantilla de Santander: ya lee consumos con tarjeta de crédito y anulaciones. Faltan las transferencias enviadas y recibidas (y débito, si llegan avisos): sumar sus `.eml` a `mail-ingestion/parsers/santander/fixtures/`, siempre sin datos personales (email, nombre, DNI, CBU, ids de seguimiento; los últimos 4 de la tarjeta se reemplazan por 4242).

## Grafo del código (graphify)

- Si existe `graphify-out/graph.json`, antes del primer grep o lectura para entender el código, correr `graphify query "<pregunta>"`; `graphify path "A" "B"` para relaciones y `graphify explain "X"` para un concepto. Leer archivos solo en las líneas que el grafo ya ubicó. Los subagentes siguen la misma regla.
- Después de cambiar código: `graphify update .` (solo AST, sin costo de API). `graphify-out/` no se commitea.
