# CloudJudge Engineering Report (M1–M7)

## Milestone Summary

| Milestone | Scope | Status |
| --- | --- | --- |
| **M1** | Custom Run (Module F) + Core Hygiene | Complete |
| **M2** | Foundation Hardening (Config, Errors, Security, Env) | Complete |
| **M3** | Scoring, Leaderboards & Deadline Enforcement | Complete |
| **M4** | Submission History & Standalone Practice | Complete |
| **M5** | Assessment Administration UI & Lifecycle | Complete |
| **M6** | DSA Topics, Analytics & Recommendations | Complete |
| **M7** | Scalability, Caching, Testing, CI/CD & Load Test Suite | Complete |

## Key Engineering Additions in M6 & M7

### M6 — DSA Topics, Analytics & Recommendations
- **Schema & Seed**: 17 core DSA topics + prerequisite DAG seeded via `npm run seed:topics` (`backend/src/scripts/seedtopics.ts`).
- **Background Aggregation**: Dedicated BullMQ `analytics` queue (`analyticsqueue.ts`) and worker (`analyticsworker.ts`) coalescing per-candidate recomputes into 5-second buckets, triggered non-blockingly from `submissionworker.ts`.
- **Minimum-Sample Guard**: `classifyTopicProficiency` requires at least 3 completed attempts (`MIN_ATTEMPTS_FOR_CLASSIFICATION`) before classifying a topic as `WEAK`, `DEVELOPING`, or `STRONG`.
- **Explainable Recommendations**: Rule-based ranking (`PREREQUISITE` > `WEAK_TOPIC` > `UNDER_PRACTICED` > `LEVEL_UP`) with human-readable reasons.
- **APIs & UI**:
  - `GET /api/topics` (cached 300s in Redis)
  - `GET /api/analytics/me`, `GET /api/analytics/recommendations`, `GET /api/analytics/admin`
  - Candidate Analytics & Recommendations page (`/candidate/analytics`)
  - Admin Platform Analytics page (`/admin/analytics`)
  - Admin DSA Topic tagging inside `ProblemEditor.tsx`

### M7 — Scalability, Caching, Testing & CI/CD
- **Env-Driven Worker Concurrency**: `SUBMISSION_WORKER_CONCURRENCY`, `CUSTOM_RUN_WORKER_CONCURRENCY`, and `ANALYTICS_WORKER_CONCURRENCY` (clamped 1..16).
- **Queue-Depth Admission Control**: `backend/src/config/admission.ts` checks `waiting + delayed` depth and responds with `429 Too Many Requests` + `Retry-After` (or `503` on queue outage) before overloading workers.
- **Safe Redis Caching & Invalidation**: `backend/src/config/cache.ts` provides fail-open JSON caching for public problem details (never caching hidden test cases) and the topics catalog, with explicit invalidation on problem updates and non-blocking `SCAN` prefix invalidation.
- **Testing & CI/CD**:
  - `backend/package.json` `"test"` script runs all unit/contract tests (`node --import tsx --test test/*.test.ts`).
  - Postman collection at `postman/CloudJudge.postman_collection.json`.
  - GitHub Actions workflow at `.github/workflows/ci.yml`.
- **Load Testing**: k6 Scenarios 1–4 in `loadtest/` covering 500-VU sustained hold, mixed authenticated load, execution burst admission control, and failure/recovery probing.
