import { Worker } from "bullmq";
import { redis } from "../config/redis.js";
import { prisma } from "../config/prisma.js";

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

    console.log("Submission retrieved successfully");
    console.log("Language:", submission.language);
    console.log("Problem:", submission.problem.title);
    console.log("Test cases:", submission.problem.testCases.length);
  },

  {
    connection: redis,
    concurrency: 2
  }
);

submissionWorker.on("completed", (job) => {
  console.log(`Job completed: ${job.id}`);
});

submissionWorker.on("failed", (job, error) => {
  console.error(`Job failed: ${job?.id}`, error.message);
});