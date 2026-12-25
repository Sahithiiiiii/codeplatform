import { Queue } from "bullmq";
import { redis } from "../config/redis.js";

export interface AnalyticsJobData {
  userId: string;
}

export const analyticsQueue = new Queue<AnalyticsJobData>("analytics", {
  connection: redis
});

export async function enqueueCandidateAnalytics(userId: string): Promise<void> {
  // Always enqueue a fresh trailing recompute so rapid submissions never drop updates.
  await analyticsQueue.add(
    "recompute-candidate-stats",
    { userId },
    {
      attempts: 3,
      backoff: { type: "exponential", delay: 1_000 },
      removeOnComplete: 500,
      removeOnFail: 1_000
    }
  );
}
