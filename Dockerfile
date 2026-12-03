# syntax=docker/dockerfile:1

# ---- build ----
FROM public.ecr.aws/docker/library/node:22.23.5-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY index.html vite.config.ts tsconfig.json ./
COPY src ./src
RUN npx vite build

# ---- serve ----
# nginx-unprivileged runs as uid 101 and listens on 8080, so no root and no
# privileged port.
FROM ghcr.io/nginx/nginx-unprivileged:1.31.10-alpine@sha256:2f67b750ab262c5821e067286dd0dc1adaee0ee8418fbe4956e751ac614b668a
ENV API_UPSTREAM=api:8000 \
    NGINX_ENTRYPOINT_LOCAL_RESOLVERS=1
COPY --chown=101:101 deploy/default.conf.template /etc/nginx/templates/default.conf.template
COPY --chown=101:101 deploy/security-headers.conf /etc/nginx/conf.d/security-headers.conf
COPY --chown=101:101 deploy/log-format.conf /etc/nginx/conf.d/00-log-format.conf
COPY --from=build --chown=101:101 /app/dist /usr/share/nginx/html
USER 101
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s CMD wget -q -O /dev/null http://127.0.0.1:8080/ || exit 1
