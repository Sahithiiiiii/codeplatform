import { Worker } from "bullmq";
import { redis } from "../config/redis.js";
import { expireOverdueParticipations } from "../services/assessmentservice.js";

export const maintenanceWorker = new Worker(
  "maintenance",
  async (job) => {
    if (job.name === "expire-overdue-assessments") {
      const expiredCount = await expireOverdueParticipations();
      if (expiredCount > 0) {
        console.log(`Maintenance: timed out ${expiredCount} overdue participation(s)`);
      }
      return { expiredCount };
    }
    return { skipped: true };
  },
  {
    connection: redis,
    concurrency: 1
  }
);

maintenanceWorker.on("error", (error) => {
  console.error("Maintenance worker error:", error);
});
