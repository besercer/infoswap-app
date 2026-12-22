FROM node:20-alpine AS base

# Install dependencies only when needed
FROM base AS deps
WORKDIR /app
COPY package.json package-lock.json* ./
COPY prisma ./prisma/
RUN npm ci

# Build the application
FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ENV NEXT_TELEMETRY_DISABLED=1
# Dummy env vars needed at build time (Next.js pre-renders pages)
ENV DATABASE_URL="postgresql://dummy:dummy@localhost:5432/dummy"
ENV AUTH_SECRET="build-time-placeholder"
ENV ENCRYPTION_MASTER_KEY="0000000000000000000000000000000000000000000000000000000000000000"
RUN npx prisma generate
RUN npm run build

# Migration image (has full node_modules for prisma CLI)
FROM base AS migrate
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY prisma ./prisma/
COPY scripts/seed-admin.js scripts/encrypt-titles.ts ./scripts/
COPY src/lib/encryption.ts src/lib/title-encryption.ts src/lib/title-backfill.ts src/lib/decryption-failed.ts ./src/lib/
CMD ["npx", "prisma", "migrate", "deploy"]

# Production image
FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

RUN addgroup --system --gid 1001 nodejs
RUN adduser --system --uid 1001 nextjs

# Create upload directory
RUN mkdir -p /data/uploads && chown nextjs:nodejs /data/uploads

COPY --from=builder /app/public ./public
COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static
COPY --from=builder /app/prisma ./prisma

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"
ENV UPLOAD_DIR="/data/uploads"

CMD ["node", "server.js"]
