FROM oven/bun:1 AS build
WORKDIR /app

# Install ALL dependencies (need lit for frontend build)
COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile

# Copy source
COPY . .

# Build frontend bundles
RUN bun run build

# Verify JS files were created
RUN ls -la public/src/admin/app.js public/src/board/app.js

# --- Production image ---
FROM oven/bun:1
WORKDIR /app

COPY package.json bun.lock* ./
RUN bun install --frozen-lockfile --production

# Copy source + built JS from build stage
COPY --from=build /app/src ./src
COPY --from=build /app/public ./public
COPY --from=build /app/scripts ./scripts

RUN mkdir -p /app/data

EXPOSE 3000

ENV NODE_ENV=production
ENV DATABASE_PATH=/app/data/retro.db

CMD ["bun", "run", "src/index.ts"]
