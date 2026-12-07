# ---- Base ----
FROM oven/bun:1.3.6 AS bun
FROM node:22-bookworm-slim AS base
COPY --from=bun /usr/local/bin/bun /usr/local/bin/bun
WORKDIR /app

# ---- Install Dependencies ----
FROM base AS deps
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# ---- Build ----
FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Disable telemetry during build
ENV NEXT_TELEMETRY_DISABLED=1
ARG APP_VERSION
# Provide a dummy SESSION_SECRET for build (actual secret is provided at runtime)
ENV SESSION_SECRET="build-time-placeholder-secret-32chars"
RUN test -n "$APP_VERSION" && \
    APP_VERSION="${APP_VERSION#v}" && \
    if [ "${#APP_VERSION}" -eq 40 ] && printf '%s' "$APP_VERSION" | grep -Eq '^[0-9a-f]+$'; then \
      APP_VERSION="$(printf '%s' "$APP_VERSION" | cut -c1-7)"; \
    fi && \
    NEXT_PUBLIC_APP_VERSION="$APP_VERSION" bun run build

# ---- Final Image ----
FROM node:22-bookworm-slim AS runner
WORKDIR /app
# Copy standalone build and static assets
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
ENV NODE_ENV=production
USER node
EXPOSE 3000
# Run the standalone Next.js server with Node.js
CMD ["node", "server.js"]
