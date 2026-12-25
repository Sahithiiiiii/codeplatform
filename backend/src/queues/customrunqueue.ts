import { Queue } from "bullmq";
import { redis } from "../config/redis.js";
import type { CustomRunJobData } from "../execution/customruntypes.js";

export const customRunQueue = new Queue<CustomRunJobData>(
  "custom-code-execution",
  {
    connection: redis
  }
);
