# Monetro

Open source (MIT) personal finance app for tracking expenses and income. Each person installs it on their own machine or server with Docker Compose. It is multi-user, so a family can share one installation.

> Monetro is still in development and has no first release yet. This README will grow as the project does.

## Features

- Accounts (bank, wallets, cash) with an opening balance and a fixed currency.
- Credit cards linked to an account, with purchases in ARS or USD.
- Income and expenses, categories, rules that complete or correct transactions, and transfers between accounts.
- Dashboard with reorderable cards, global currency and date-range filters, and USD conversion using the Ámbito dollar rate.
- Imports:
  - **Banco Santander by email:** reads card purchase, refund and outgoing transfer notices from a Gmail mailbox, using an app password.
  - **Mercado Pago by application:** pulls the last 90 days of payments with the Access Token of your own app.
  - **Statements, fixed deposits and accounts:** imported from bank PDF or Excel files.

Notice parsing is template-based only. No AI is involved.

## Requirements

- [Docker](https://docs.docker.com/get-docker/) with Docker Compose.
- For local development: Node.js 22 or newer, and `corepack` (bundled with Node) to run pnpm.

## Install with Docker Compose

1. Clone the repository and enter the folder.
2. Create a `.env` file next to `docker-compose.yml`, based on `.env.example`, with two secrets:

   ```sh
   openssl rand -hex 32   # JWT_SECRET
   openssl rand -hex 32   # ENCRYPTION_KEY
   ```

   `ENCRYPTION_KEY` encrypts the mail app passwords. If you change it later, you will need to reconnect the mailboxes.

3. Start everything:

   ```sh
   docker compose --profile app up -d --build
   ```

4. Open [http://localhost:3000](http://localhost:3000). The API is served under `/api` and the web app from the same origin. Migrations run on startup.

If you access it from another machine on the local network over plain HTTP, set `COOKIE_SECURE=false` in `.env`.

## Local development

1. Start Postgres:

   ```sh
   docker compose up -d
   ```

2. Copy `apps/api/.env.example` to `apps/api/.env` and fill in `JWT_SECRET` and `ENCRYPTION_KEY`.
3. Install dependencies and start everything:

   ```sh
   corepack pnpm install
   corepack pnpm dev
   ```

   The API is at `http://localhost:3000/api`. `GET /api/health` checks the database.

Migrations:

```sh
corepack pnpm --filter @monetro/api db:generate
corepack pnpm --filter @monetro/api db:migrate
```

Schemas live in `apps/api/src/modules/*/infrastructure/*.schema.ts`, one per module.

> On some machines the `pnpm` on the PATH runs a Node version that cannot install native packages. Use `corepack pnpm` to avoid that.

## Environment variables

| Variable | Purpose |
|---|---|
| `PORT` | API port (default `3000`). |
| `DATABASE_URL` | Postgres connection string. |
| `JWT_SECRET` | Signs the access tokens. |
| `ENCRYPTION_KEY` | AES-256-GCM key used to store mail app passwords and Mercado Pago tokens encrypted. |
| `COOKIE_SECURE` | `true` by default. Set to `false` only when serving Monetro over plain HTTP. |
| `JOBS_ENABLED` | Enables the background jobs (mail and Mercado Pago sync). |

## Repository structure

```
apps/
  api/        Backend: NestJS + Drizzle + Postgres (modular monolith)
  web/        Frontend: React + Vite + TanStack Router and Query
packages/
  shared/     Shared contracts: Zod schemas, types, catalogs and errors
```

Each API module has its own layers (domain, application, infrastructure) and only exposes what is in its `index.ts`. Architecture, money rules and visual design are documented in [CLAUDE.md](CLAUDE.md) and [apps/web/DESIGN.md](apps/web/DESIGN.md).

## Tests and quality

```sh
corepack pnpm typecheck
corepack pnpm lint
corepack pnpm test
```

## License

MIT. See [LICENSE](LICENSE).
