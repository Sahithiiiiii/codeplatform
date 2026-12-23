
import { Worker } from "bullmq";
import { redis } from "../config/redis.js";
import { prisma } from "../config/prisma.js";

import { getExecutor } from "../execution/executordispatcher.js";
import { evaluateExecution } from "../execution/evaluator.js";

import type {
  SupportedLanguage
} from "../execution/executiontypes.js";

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

    const claimed = await prisma.submission.updateMany({
      where: {
        id: submissionId,
        status: "QUEUED"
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

      const completed = await prisma.submission.updateMany({
        where: {
          id: submissionId,
          status: "RUNNING"
        },
        data: {
          status: "COMPLETED",
          verdict: evaluation.verdict,
          executionTimeMs: evaluation.executionTimeMs,
          memoryUsedMb: evaluation.memoryUsedMb,
          stdout: evaluation.stdout,
          stderr: evaluation.stderr,
          errorMessage: evaluation.errorMessage
        }
      });

      if (completed.count !== 1) {
        const currentSubmission = await prisma.submission.findUnique({
          where: { id: submissionId },
          select: { status: true }
        });

        if (
          currentSubmission?.status !== "COMPLETED" &&
          currentSubmission?.status !== "FAILED"
        ) {
          throw new Error("Submission result could not be saved");
        }
      }

      console.log(
        `Submission ${submissionId}: ${evaluation.verdict}`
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
    concurrency: 2
  }
);

// Runs when a job fails after its retry attempts are exhausted.
submissionWorker.on("failed", async (job, error) => {
  console.error(`Job failed: ${job?.id}`, error.message);

  if (!job) return;

  const maxAttempts = job.opts.attempts ?? 1;

  if (job.attemptsMade < maxAttempts) {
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
