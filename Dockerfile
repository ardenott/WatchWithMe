# ---- Build frontend ----
FROM node:24-alpine AS frontend-builder
WORKDIR /app/frontend

COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci

COPY frontend/ ./
RUN npm run build

# ---- Backend dependencies ----
# better-sqlite3 is compiled on install; the build tools stay out of the final image
FROM node:24-alpine AS backend-deps
WORKDIR /app/backend

RUN apk add --no-cache python3 make g++
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev

# ---- Production image ----
FROM node:24-alpine AS production
WORKDIR /app

# Copy backend dependencies
COPY backend/package.json ./backend/
COPY --from=backend-deps /app/backend/node_modules ./backend/node_modules

# Copy backend source
COPY backend/src ./backend/src

# Copy built frontend
COPY --from=frontend-builder /app/frontend/dist ./frontend/dist

# Data volume for SQLite
RUN mkdir -p /data
VOLUME ["/data"]

ENV NODE_ENV=production
ENV PORT=3000
ENV DATA_DIR=/data

EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=10s --start-period=15s \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1

CMD ["node", "backend/src/index.js"]
