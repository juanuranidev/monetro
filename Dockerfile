# Una sola imagen: la API (NestJS) en :3000/api y, en el mismo origen, la web compilada.
# Las migraciones corren solas al arrancar (DatabaseModule).

FROM node:22-bookworm-slim AS base
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
    PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /repo

# Instalación separada del código: la capa de dependencias se reutiliza mientras no cambien los package.json.
FROM base AS deps
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN corepack pnpm install --frozen-lockfile

FROM deps AS build
COPY . .
RUN corepack pnpm --filter @monetro/shared build \
 && corepack pnpm --filter @monetro/api build \
 && corepack pnpm --filter @monetro/web build \
 && corepack pnpm --filter @monetro/api deploy --prod /out/api

FROM base AS runtime
ENV NODE_ENV=production \
    PORT=3000 \
    WEB_DIR=/app/web
WORKDIR /app/api
# Dependencias de producción de la API (con @monetro/shared incluido), código compilado y migraciones.
COPY --from=build /out/api/ ./
COPY --from=build /repo/apps/api/dist ./dist
COPY --from=build /repo/apps/api/drizzle ./drizzle
COPY --from=build /repo/apps/web/dist /app/web
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"
USER node
CMD ["node", "dist/main.js"]
