import { Queue } from "bullmq";
import { redis } from "../config/redis.js";

export const maintenanceQueue = new Queue("maintenance", {
  connection: redis
});

export async function scheduleMaintenanceJobs() {
  await maintenanceQueue.upsertJobScheduler(
    "expire-overdue-assessments",
    {
      every: 60_000
    },
    {
      name: "expire-overdue-assessments",
      data: {},
      opts: {
        removeOnComplete: 50,
        removeOnFail: 100
      }
    }
  );
}
