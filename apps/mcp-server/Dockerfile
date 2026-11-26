FROM node:20-alpine AS base
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
WORKDIR /app

COPY pnpm-workspace.yaml package.json pnpm-lock.yaml* tsconfig.base.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/mcp-server/package.json ./apps/mcp-server/

RUN pnpm install --filter @parcelshield/mcp-server...

COPY packages/shared ./packages/shared
COPY apps/mcp-server ./apps/mcp-server

RUN pnpm --filter @parcelshield/shared build && pnpm --filter @parcelshield/mcp-server build

EXPOSE 4100
CMD ["node", "apps/mcp-server/dist/index.js"]
