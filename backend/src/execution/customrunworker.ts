import { Worker } from "bullmq";

import { redis } from "../config/redis.js";
import { getExecutor } from "./executordispatcher.js";
import {
  getCustomRun,
  markCustomRunFailed,
  transitionCustomRun
} from "./customrunstore.js";
import {
  CUSTOM_RUN_MEMORY_LIMIT_MB,
  CUSTOM_RUN_TIME_LIMIT_MS
} from "./customrunlimits.js";
import type { ExecutionResult } from "./executiontypes.js";
import type { CustomRunJobData } from "./customruntypes.js";

function parseConcurrency(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 16 ? parsed : fallback;
}

const customRunConcurrency = parseConcurrency(
  process.env.CUSTOM_RUN_WORKER_CONCURRENCY,
  2
);

export const customRunWorker = new Worker<CustomRunJobData>(
  "custom-code-execution",
  async (job) => {
    const { runId } = job.data;
    let run = await getCustomRun(runId);

    if (!run) {
      return;
    }

    if (run.status === "QUEUED") {
      run = await transitionCustomRun(
        runId,
        "QUEUED",
        "RUNNING",
        null,
        null
      );

      if (!run) {
        return;
      }
    } else if (run.status !== "RUNNING") {
      return;
    }

    let execution: ExecutionResult;

    try {
      execution = await getExecutor(run.language).execute({
        sourceCode: run.sourceCode,
        testCases: [{ testCaseId: "custom-input", input: run.stdin }],
        timeLimitMs: CUSTOM_RUN_TIME_LIMIT_MS,
        memoryLimitMb: CUSTOM_RUN_MEMORY_LIMIT_MB
      });
    } catch (error) {
      console.error(`Custom run ${runId} failed:`, error);
      await transitionCustomRun(
        runId,
        "RUNNING",
        "FAILED",
        null,
        "Execution processing failed"
      );
      return;
    }

    const testCaseResult = execution.testCaseResults[0];
    const compilationError = execution.compilationError;
    const compilationTimedOut = execution.compilationTimedOut;
    const result = {
      stdout: testCaseResult?.stdout ?? "",
      stderr:
        testCaseResult?.stderr ??
        (compilationError ??
          (compilationTimedOut ? "Compilation timed out" : "")),
      exitCode: testCaseResult?.exitCode ?? null,
      executionTimeMs: testCaseResult?.executionTimeMs ?? null,
      timedOut: testCaseResult?.timedOut ?? compilationTimedOut,
      outputLimitExceeded: execution.outputLimitExceeded,
      compilationError,
      compilationTimedOut
    };

    await transitionCustomRun(
      runId,
      "RUNNING",
      "COMPLETED",
      result,
      null
    );
  },
  {
    connection: redis,
    concurrency: customRunConcurrency,
    maxStalledCount: 1,
    stalledInterval: 30_000
  }
);

customRunWorker.on("failed", async (job, error) => {
  console.error(`Custom-run job failed: ${job?.id}`, error.message);

  if (!job) return;

  const attemptsExhausted =
    job.attemptsMade >= (job.opts.attempts ?? 1);
  const stalledRecoveryExhausted =
    error.message === "job stalled more than allowable limit";

  if (!attemptsExhausted && !stalledRecoveryExhausted) {
    return;
  }

  try {
    await markCustomRunFailed(
      job.data.runId,
      "Execution processing failed"
    );
  } catch (updateError) {
    console.error("Unable to update failed custom run:", updateError);
  }
});

customRunWorker.on("completed", (job) => {
  console.log(`Custom run completed: ${job.id}`);
});
