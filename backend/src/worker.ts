import { submissionWorker } from "./execution/submissionworker.js";
import { customRunWorker } from "./execution/customrunworker.js";
import { maintenanceWorker } from "./execution/maintenanceworker.js";
import { analyticsWorker } from "./execution/analyticsworker.js";
import { scheduleMaintenanceJobs } from "./queues/maintenancequeue.js";
import { redis } from "./config/redis.js";
import { pgPool, prisma } from "./config/prisma.js";

console.log("CloudJudge execution worker started");

submissionWorker.on("ready", () => {
  console.log("Worker connected to Redis and ready for jobs");
});

customRunWorker.on("ready", () => {
  console.log("Custom-run worker connected to Redis and ready for jobs");
});

maintenanceWorker.on("ready", () => {
  console.log("Maintenance worker connected to Redis and ready for jobs");
  void scheduleMaintenanceJobs().catch((error) => {
    console.error("Failed to schedule maintenance jobs:", error);
  });
});

analyticsWorker.on("ready", () => {
  console.log("Analytics worker connected to Redis and ready for jobs");
});

submissionWorker.on("error", (error) => {
  console.error("Worker error:", error);
});

customRunWorker.on("error", (error) => {
  console.error("Custom-run worker error:", error);
});

let shuttingDown = false;

async function shutdown() {
  if (shuttingDown) return;

  shuttingDown = true;
  console.log("Shutting down execution worker...");

  try {
    await submissionWorker.close();
    await customRunWorker.close();
    await maintenanceWorker.close();
    await analyticsWorker.close();
    await redis.quit();
    await prisma.$disconnect();
    await pgPool.end();

    console.log("Worker shut down successfully");
    process.exit(0);
  } catch (error) {
    console.error("Worker shutdown error:", error);
    process.exit(1);
  }
}

process.on("SIGINT", () => void shutdown());
process.on("SIGTERM", () => void shutdown());
