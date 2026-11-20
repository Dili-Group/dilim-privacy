# Privacy service image. Build from the repo root (the service depends on the workspace package):
#   docker build -f apps/service/Dockerfile -t dilim-privacy-service .
# Migrations: run `node dist/db/migrate.js` with the same image before starting a new version.
FROM node:24-alpine AS build
WORKDIR /repo
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/privacy-js/package.json packages/privacy-js/
COPY apps/service/package.json apps/service/
RUN pnpm install --frozen-lockfile --filter @dili-group/privacy-service...
# Sources only (explicit paths keep host node_modules/dist out without a .dockerignore).
COPY packages/privacy-js/tsconfig.json packages/privacy-js/
COPY packages/privacy-js/src packages/privacy-js/src
COPY apps/service/tsconfig.json apps/service/tsconfig.build.json apps/service/
COPY apps/service/src apps/service/src
COPY apps/service/drizzle apps/service/drizzle
RUN pnpm --filter @dili-group/privacy-service... build \
  && pnpm deploy --filter @dili-group/privacy-service --prod --legacy /out

FROM node:24-alpine
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build --chown=node:node /out ./
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
