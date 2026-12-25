import { Worker } from "bullmq";
import { redis } from "../config/redis.js";
import { prisma } from "../config/prisma.js";
import { getExecutor } from "../execution/executordispatcher.js";
import { evaluateExecution } from "../execution/evaluator.js";
import type { SupportedLanguage } from "../execution/executiontypes.js";
import { persistSubmissionEvaluation } from "../services/scoringservice.js";
import { enqueueCandidateAnalytics } from "../queues/analyticsqueue.js";

const STALE_RUNNING_MS = 120_000;

function parseConcurrency(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 && parsed <= 16 ? parsed : fallback;
}

const workerConcurrency = parseConcurrency(
  process.env.SUBMISSION_WORKER_CONCURRENCY,
  2
);

export const submissionWorker = new Worker(
  "code-execution",

  async (job) => {
    const { submissionId } = job.data;

    console.log(`Processing submission: ${submissionId}`);

    const submission = await prisma.submission.findUnique({
      where: {
        id: submissionId
      },
      include: {
        problem: {
          include: {
            testCases: {
              orderBy: {
                position: "asc"
              }
            }
          }
        }
      }
    });

    if (!submission) {
      throw new Error(`Submission not found: ${submissionId}`);
    }

    if (submission.status === "COMPLETED" || submission.status === "FAILED") {
      return submission;
    }

    const staleBefore = new Date(Date.now() - STALE_RUNNING_MS);

    const claimed = await prisma.submission.updateMany({
      where: {
        id: submissionId,
        OR: [
          { status: "QUEUED" },
          {
            status: "RUNNING",
            updatedAt: { lte: staleBefore }
          }
        ]
      },
      data: {
        status: "RUNNING"
      }
    });

    if (claimed.count !== 1) {
      const currentSubmission = await prisma.submission.findUnique({
        where: { id: submissionId },
        select: { status: true }
      });

      if (
        currentSubmission?.status === "COMPLETED" ||
        currentSubmission?.status === "FAILED"
      ) {
        return currentSubmission;
      }

      throw new Error("Submission is already being processed");
    }

    try {
      const executor = getExecutor(
        submission.language as SupportedLanguage
      );

      const executionResult = await executor.execute({
        sourceCode: submission.sourceCode,
        testCases: submission.problem.testCases.map((testCase) => ({
          testCaseId: testCase.id,
          input: testCase.input
        })),
        timeLimitMs: submission.problem.timeLimitMs,
        memoryLimitMb: submission.problem.memoryLimitMb
      });

      const expectedTestCases = submission.problem.testCases.map(
        (testCase) => ({
          testCaseId: testCase.id,
          expectedOutput: testCase.expectedOutput
        })
      );

      const evaluation = evaluateExecution(
        executionResult,
        expectedTestCases
      );

      const outcome = await persistSubmissionEvaluation(
        submissionId,
        evaluation
      );

      // Background analytics update; never fail a completed submission if enqueueing fails.
      void enqueueCandidateAnalytics(submission.userId).catch((analyticsError) => {
        console.error(
          `Failed to enqueue analytics for user ${submission.userId}:`,
          analyticsError
        );
      });

      console.log(
        `Submission ${submissionId}: ${evaluation.verdict}` +
          (outcome.pointsAwarded > 0 ? ` (+${outcome.pointsAwarded} pts)` : "")
      );

      return evaluation;
    } catch (error) {
      await prisma.submission.updateMany({
        where: {
          id: submissionId,
          status: "RUNNING"
        },
        data: {
          status: "QUEUED"
        }
      });

      throw error;
    }
  },

  {
    connection: redis,
    concurrency: workerConcurrency,
    maxStalledCount: 2,
    stalledInterval: 30_000
  }
);

submissionWorker.on("failed", async (job, error) => {
  console.error(`Job failed: ${job?.id}`, error.message);

  if (!job) return;

  const maxAttempts = job.opts.attempts ?? 1;
  const stalledExhausted = error.message === "job stalled more than allowable limit";

  if (job.attemptsMade < maxAttempts && !stalledExhausted) {
    return;
  }

  try {
    await prisma.submission.updateMany({
      where: {
        id: job.data.submissionId,
        status: {
          in: ["QUEUED", "RUNNING"]
        }
      },
      data: {
        status: "FAILED",
        verdict: "INTERNAL_ERROR",
        errorMessage: "Execution processing failed"
      }
    });
  } catch (databaseError) {
    console.error(
      "Unable to update failed submission:",
      databaseError
    );
  }
});

submissionWorker.on("completed", (job) => {
  console.log(`Job completed: ${job.id}`);
});
