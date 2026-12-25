import { Worker } from "bullmq";
import { redis } from "../config/redis.js";
import type { AnalyticsJobData } from "../queues/analyticsqueue.js";
import { recomputeCandidateTopicStats } from "../services/analyticsservice.js";
import { cacheInvalidatePrefix } from "../config/cache.js";
import { buildAiRecsCachePrefix } from "../services/airecommendationservice.js";

function parseConcurrency(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 16 ? parsed : fallback;
}

const workerConcurrency = parseConcurrency(
  process.env.ANALYTICS_WORKER_CONCURRENCY,
  2
);

export const analyticsWorker = new Worker<AnalyticsJobData>(
  "analytics",
  async (job) => {
    const { userId } = job.data;
    const topicsUpdated = await recomputeCandidateTopicStats(userId);
    // Invalidate cached AI recommendations so the next fetch reflects new submission stats.
    await cacheInvalidatePrefix(buildAiRecsCachePrefix(userId));
    console.log(`Analytics updated for user ${userId}: ${topicsUpdated} topic(s)`);
    return { userId, topicsUpdated };
  },
  {
    connection: redis,
    concurrency: workerConcurrency,
    maxStalledCount: 2,
    stalledInterval: 30_000
  }
);

analyticsWorker.on("failed", (job, error) => {
  console.error(`Analytics job failed: ${job?.id}`, error.message);
});

analyticsWorker.on("error", (error) => {
  console.error("Analytics worker error:", error);
});
