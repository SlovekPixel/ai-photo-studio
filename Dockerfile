FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
ENV COREPACK_ENABLE_DOWNLOAD_PROMPT=0 YARN_ENABLE_TELEMETRY=0 TURBO_TELEMETRY_DISABLED=1
COPY package.json yarn.lock .yarnrc.yml ./
COPY apps/backend/package.json apps/backend/
COPY apps/frontend/package.json apps/frontend/
COPY packages/constants/package.json packages/constants/
COPY packages/types/package.json packages/types/
RUN corepack yarn install --immutable

FROM dependencies AS build
COPY . .
RUN corepack yarn build

FROM build AS production-dependencies
RUN corepack yarn workspaces focus backend --production && mkdir -p /app/apps/backend/node_modules

FROM node:24-bookworm-slim AS backend
ENV NODE_ENV=production
WORKDIR /app/apps/backend
COPY --from=production-dependencies /app/node_modules /app/node_modules
COPY --from=production-dependencies /app/packages /app/packages
COPY --from=production-dependencies /app/apps/backend/node_modules ./node_modules
COPY --from=build /app/apps/backend/package.json ./
COPY --from=build /app/apps/backend/dist ./dist
COPY deploy/scripts/active-generations.mjs deploy/scripts/backup-db.mjs deploy/scripts/backup-loop.sh deploy/scripts/probe-web.mjs /app/ops/
USER node
CMD ["node", "dist/main.js"]

FROM nginx:1.28-alpine AS web
RUN rm /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/frontend/dist /usr/share/nginx/html
COPY deploy/nginx/common.conf /etc/nginx/conf.d/00-studio.conf
COPY deploy/nginx/snippets/ /etc/nginx/snippets/
COPY deploy/nginx/watch-certificate.sh /docker-entrypoint.d/40-watch-certificate.sh
RUN chmod +x /docker-entrypoint.d/40-watch-certificate.sh
