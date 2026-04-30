# ─── Dependencies ────────────────────────────────────────────────────────────
FROM node:18-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

# ─── Development ─────────────────────────────────────────────────────────────
FROM deps AS development
COPY . .
ENV NODE_ENV=development
EXPOSE 3000
CMD ["npm", "run", "dev"]

# ─── Build ────────────────────────────────────────────────────────────────────
FROM deps AS builder
COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm run build

# ─── Production ───────────────────────────────────────────────────────────────
FROM node:18-alpine AS production
WORKDIR /app

RUN addgroup -S denison && adduser -S denison -G denison

COPY --from=builder --chown=denison:denison /app/.next/standalone ./
COPY --from=builder --chown=denison:denison /app/.next/static ./.next/static
COPY --from=builder --chown=denison:denison /app/public ./public

USER denison
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:3000/api/health || exit 1

CMD ["node", "server.js"]
