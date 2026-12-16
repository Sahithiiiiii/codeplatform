import { Queue } from "bullmq";
import { redis } from "../config/redis.js";

export const submissionQueue = new Queue("code-execution", {
  connection: redis
});