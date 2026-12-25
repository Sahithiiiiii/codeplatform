import { Queue } from "bullmq";
import { redis } from "../config/redis.js";

export interface AnalyticsJobData {
  userId: string;
}

export const analyticsQueue = new Queue<AnalyticsJobData>("analytics", {
  connection: redis
});

export async function enqueueCandidateAnalytics(userId: string): Promise<void> {
  // Bucket by 5-second windows to coalesce rapid bursts for the same candidate.
  const bucket = Math.floor(Date.now() / 5_000);
  await analyticsQueue.add(
    "recompute-candidate-stats",
    { userId },
    {
      jobId: `analytics-${userId}-${bucket}`,
      attempts: 3,
      backoff: { type: "exponential", delay: 1_000 },
      removeOnComplete: 500,
      removeOnFail: 1_000
    }
  );
}
