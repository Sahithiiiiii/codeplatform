import { submissionWorker } from "./execution/submissionworker.js";
import { customRunWorker } from "./execution/customrunworker.js";
import { redis } from "./config/redis.js";
import { prisma } from "./config/prisma.js";

console.log("CloudJudge execution worker started");

submissionWorker.on("ready", () => {
  console.log("Worker connected to Redis and ready for jobs");
});

customRunWorker.on("ready", () => {
  console.log("Custom-run worker connected to Redis and ready for jobs");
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
    await redis.quit();
    await prisma.$disconnect();

    console.log("Worker shut down successfully");
    process.exit(0);
  } catch (error) {
    console.error("Worker shutdown error:", error);
    process.exit(1);
  }
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);