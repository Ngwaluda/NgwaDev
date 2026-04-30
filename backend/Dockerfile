# ─── Base ────────────────────────────────────────────────────────────────────
FROM node:18-alpine AS base
WORKDIR /app
RUN apk add --no-cache tini
COPY package*.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ─── Development (hot-reload) ─────────────────────────────────────────────────
FROM base AS development
RUN npm ci
COPY . .
ENV NODE_ENV=development
EXPOSE 4000
CMD ["node", "--watch", "src/index.js"]

# ─── Production ───────────────────────────────────────────────────────────────
FROM base AS production
COPY . .

# Security: run as non-root user
RUN addgroup -S denison && adduser -S denison -G denison
USER denison

ARG BUILD_DATE
ARG GIT_COMMIT
ARG VERSION

LABEL org.opencontainers.image.created="${BUILD_DATE}" \
      org.opencontainers.image.revision="${GIT_COMMIT}" \
      org.opencontainers.image.version="${VERSION}" \
      org.opencontainers.image.title="denison-backend"

ENV NODE_ENV=production
EXPOSE 4000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s --retries=3 \
  CMD wget -qO- http://localhost:4000/api/v1/health || exit 1

ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "src/index.js"]
