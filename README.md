# CloudJudge: Online Coding Assessment Platform

A full-stack online judge for coding practice and timed assessments in Python, Java and C++. Submissions are judged asynchronously by queue workers, so the API never blocks on code execution.

**Live demo:** https://codeplatform-taupe.vercel.app
(The free demo uses the public Piston service for execution, which requires whitelisting. Run locally with Docker for code execution.)

## Features
- Role-based access (Admin, Candidate) with JWT authentication and bcrypt password hashing
- Problem management with sample and hidden test cases, and DSA topic tags
- Timed assessments with scoring, deadlines and leaderboards
- Monaco code editor, custom-input runs and submission history
- Topic-wise analytics and problem recommendations, with optional Gemini coaching and a rule-based fallback

## Architecture

```mermaid
flowchart LR
  U[React SPA] -->|REST + JWT| A[Express API]
  A --> P[(PostgreSQL)]
  A -->|enqueue| R[(Redis / BullMQ)]
  R --> W[Workers]
  W --> S[Docker sandbox or Piston]
  W --> P
  W --> R
```

### Submission flow
1. The API validates the request, checks queue depth, saves the submission as `QUEUED` and enqueues a job.
2. A worker claims it with a conditional update (`QUEUED` to `RUNNING`).
3. The code runs against each test case.
4. The verdict and score are saved in one database transaction.
5. The client polls until the submission is `COMPLETED` or `FAILED`.

## Design decisions
| Concern | Approach |
|---|---|
| Slow execution | BullMQ queues; workers can run as a separate process |
| Overload | Queue-depth admission control (429 with `Retry-After`) and Redis rate limiting with an atomic Lua script |
| Failures | Submission jobs retry up to 3 times with backoff; stale `RUNNING` jobs can be reclaimed |
| Duplicate scoring | Unique solve record per participant and problem, written transactionally |
| Untrusted code | No network, memory/CPU/PID limits, dropped capabilities, read-only filesystem, non-root user when the worker is non-root, 1 MiB output cap |
| Read load | Redis caching with invalidation on updates |

The Docker protections apply to the Docker driver, not to Piston.

## Tech stack
**Frontend:** React, TypeScript, Vite, Monaco Editor
**Backend:** Node.js, Express 5, TypeScript, Zod, Prisma
**Data:** PostgreSQL, Redis, BullMQ
**DevOps:** Docker, GitHub Actions, k6, Vercel, Render

## Run locally
Requires Node.js 22 and Docker.

```bash
docker compose up -d --wait
cd backend
cp .env.example .env      # set a strong JWT_SECRET
npm ci
npx prisma migrate deploy
npx prisma generate
npm run seed:topics
npm run create:admin
npm run dev               # terminal 1: API
npm run worker:dev        # terminal 2: workers
```

```bash
cd frontend
npm ci
npm run dev               # http://localhost:5173
```

## Testing
```bash
cd backend && npm test
```

### Load test (health endpoint, Google Cloud Shell)
| Virtual users | Duration | Requests | Failed | p95 latency |
|---|---|---|---|---|
| 50 | 30 s | 1,500 (about 50/s) | 0% | 12.53 ms |

This measures the basic HTTP layer only, not database or code-execution capacity.

## Known limitations and next steps
- Load-test code submissions and compare worker concurrency
- Count rate limits per user for logged-in routes, since shared networks share an IP
- Run workers on dedicated hosts to isolate untrusted code
- Report memory usage and a separate "memory limit exceeded" verdict
