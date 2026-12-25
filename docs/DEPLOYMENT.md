# CloudJudge Deployment Guide (Zero-Cost / Hybrid)

## Architecture Overview
- **Frontend**: Static Vite React SPA (Vercel / Cloudflare Pages / Netlify free tier).
- **Backend API**: Node.js + Express 5 + Prisma (Render / Railway / Fly.io / Oracle Cloud Always Free VM).
- **Execution Worker**: Separate Node.js process running BullMQ workers (`submissionWorker`, `customRunWorker`, `maintenanceWorker`, `analyticsWorker`) with Docker socket access for sandboxed Python/Java/C++ execution.
- **PostgreSQL 17**: Neon / Supabase free tier (or self-hosted container in Docker Compose).
- **Redis 7**: Upstash Redis (`rediss://` TLS via `REDIS_URL`) or self-hosted Redis container.

## Local Production-Like Stack
```bash
# 1. Start PostgreSQL + Redis
docker compose up -d

# 2. Configure backend env
cp backend/.env.example backend/.env
# Edit DATABASE_URL, REDIS_URL/HOST, JWT_SECRET, CORS_ORIGIN

# 3. Apply migrations & seed DSA topics
cd backend
npm ci
npx prisma migrate deploy
npx prisma generate
npm run seed:topics
npm run create:admin

# 4. Run API & Worker
npm run build
npm start          # Terminal 1
npm run worker:start # Terminal 2

# 5. Build & serve frontend
cd ../frontend
npm ci
npm run build
npm run preview
```

## Required Environment Variables (Backend)
- `DATABASE_URL` — PostgreSQL connection string
- `PG_POOL_MAX`, `PG_IDLE_TIMEOUT_MS`, `PG_CONNECTION_TIMEOUT_MS` — bounded pg pool
- `REDIS_URL` (supports `rediss://` TLS) or `REDIS_HOST` / `REDIS_PORT` / `REDIS_PASSWORD` / `REDIS_TLS`
- `JWT_SECRET` — strong random 32+ byte secret
- `JWT_EXPIRES_IN` — token lifetime (e.g. `1d`)
- `CORS_ORIGIN` — comma-separated frontend origins
- `SUBMISSION_WORKER_CONCURRENCY`, `CUSTOM_RUN_WORKER_CONCURRENCY`, `ANALYTICS_WORKER_CONCURRENCY` — worker pool sizes (1..16)
- `MAX_SUBMISSION_QUEUE_DEPTH`, `MAX_CUSTOM_RUN_QUEUE_DEPTH` — admission-control caps returning HTTP `429` + `Retry-After`
- `CACHE_ENABLED` — toggle Redis caching (`true`/`false`)

## Tuning Checklist for 500 VUs
1. Keep `PG_POOL_MAX` aligned with database `max_connections` (e.g., 20 per API replica).
2. Enable `CACHE_ENABLED=true` so public problem statements and topic catalogs absorb read spikes without hitting Postgres.
3. Tune `SUBMISSION_WORKER_CONCURRENCY` and `CUSTOM_RUN_WORKER_CONCURRENCY` to match available CPU cores & RAM for Docker sandboxes.
4. Keep `MAX_SUBMISSION_QUEUE_DEPTH` / `MAX_CUSTOM_RUN_QUEUE_DEPTH` bounded to protect workers during bursts.
5. Verify API and worker health via `GET /api/health` and shut down cleanly on `SIGTERM`.
