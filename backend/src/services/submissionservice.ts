
import { prisma } from "../config/prisma.js";
import type { Prisma } from "../generated/prisma/client.js";
import type {
  CreateSubmissionInput,
  SubmissionHistoryQuery
} from "../validators/submissionvalidator.js";
import { submissionQueue } from "../queues/submissionqueue.js";
import { expireOverdueParticipations } from "./assessmentservice.js";
import { buildCandidateVisibleProblemWhere } from "./problemservice.js";
export async function createSubmission(
  data: CreateSubmissionInput,
  userId: string
) {
  let submission;
  try {
    submission = await prisma.$transaction(async (tx) => {

    // 1. Check whether the problem exists
    const problem = await tx.problem.findUnique({
      where: {
        id: data.problemId
      },
      select: {
        id: true
      }
    });

    if (!problem) {
      throw new Error("PROBLEM_NOT_FOUND");
    }

    // 2. Prepare participation information
    let participantId: string | null = null;

    // 3. Perform assessment-specific validations
    if (data.assessmentId) {
      const participation =
        await tx.assessmentParticipant.findUnique({
          where: {
            assessmentId_userId: {
              assessmentId: data.assessmentId,
              userId
            }
          },
          select: {
            id: true,
            status: true,
            assessment: {
              select: {
                status: true,
                endsAt: true
              }
            }
          }
        });

      if (!participation) {
        throw new Error("PARTICIPANT_NOT_FOUND");
      }

      if (participation.status !== "IN_PROGRESS") {
        throw new Error("PARTICIPATION_NOT_ACTIVE");
      }

      if (participation.assessment.status !== "PUBLISHED") {
        throw new Error("ASSESSMENT_NOT_AVAILABLE");
      }

      const now = new Date();

      if (
        participation.assessment.endsAt &&
        now >= participation.assessment.endsAt
      ) {
        throw new Error("ASSESSMENT_ENDED");
      }

      // 4. Check whether this problem belongs to the assessment
      const assessmentProblem =
        await tx.assessmentProblem.findUnique({
          where: {
            assessmentId_problemId: {
              assessmentId: data.assessmentId,
              problemId: data.problemId
            }
          },
          select: {
            problemId: true
          }
        });

      if (!assessmentProblem) {
        throw new Error("PROBLEM_NOT_IN_ASSESSMENT");
      }

      participantId = participation.id;
    } else {
      // Standalone practice submission: hide problems locked in draft/unstarted assessments.
      const visibleProblem = await tx.problem.findFirst({
        where: {
          id: data.problemId,
          ...buildCandidateVisibleProblemWhere(userId)
        },
        select: { id: true }
      });

      if (!visibleProblem) {
        throw new Error("PROBLEM_NOT_FOUND");
      }
    }

    // 5. Create the submission
    return await tx.submission.create({
      data: {
        userId,
        problemId: data.problemId,
        sourceCode: data.sourceCode,
        language: data.language,
        assessmentId: data.assessmentId ?? null,
        participantId,
        status: "QUEUED"
      }
    });
  });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "ASSESSMENT_ENDED" &&
      data.assessmentId
    ) {
      await expireOverdueParticipations({
        assessmentId: data.assessmentId,
        userId
      });
    }
    throw error;
  }

  try {
  await submissionQueue.add(
    "execute-submission",
    {
      submissionId: submission.id
    },
    {
      jobId: submission.id,
      attempts: 3,
      backoff: {
        type: "exponential",
        delay: 2000
      },
      removeOnComplete: 1000,
      removeOnFail: 5000
    }
  );
} catch (error) {
  await prisma.submission.update({
    where: {
      id: submission.id
    },
    data: {
      status: "FAILED",
      verdict: "INTERNAL_ERROR",
      errorMessage: "Unable to add submission to execution queue"
    }
  });

  throw new Error("QUEUE_UNAVAILABLE");
}

return submission;
}

export async function getSubmissionStatus(
  submissionId: string,
  userId: string,
  role: "ADMIN" | "CANDIDATE"
) {
  const submission = await prisma.submission.findUnique({
    where: {
      id: submissionId
    },
    select: {
      id: true,
      userId: true,
      language: true,
      status: true,
      verdict: true,
      executionTimeMs: true,
      memoryUsedMb: true,
      createdAt: true,
      problem: {
        select: {
          id: true,
          title: true
        }
      }
    }
  });

  if (!submission) {
    throw new Error("SUBMISSION_NOT_FOUND");
  }

  if (role !== "ADMIN" && submission.userId !== userId) {
    throw new Error("SUBMISSION_FORBIDDEN");
  }

  let errorMessage: string | null = null;

  if (submission.status === "FAILED") {
    errorMessage = "Submission processing failed. Please try again later.";
  } else if (submission.status === "COMPLETED") {
    switch (submission.verdict) {
      case "COMPILATION_ERROR":
        errorMessage = "Compilation failed.";
        break;
      case "RUNTIME_ERROR":
        errorMessage = "Program terminated with a runtime error.";
        break;
      case "TIME_LIMIT_EXCEEDED":
        errorMessage = "Execution time limit exceeded.";
        break;
      case "INTERNAL_ERROR":
        errorMessage = "The submission could not be evaluated.";
        break;
    }
  }

  return {
    id: submission.id,
    problem: submission.problem,
    language: submission.language,
    status: submission.status,
    verdict: submission.verdict,
    executionTimeMs: submission.executionTimeMs,
    memoryUsedMb: submission.memoryUsedMb,
    createdAt: submission.createdAt,
    errorMessage
  };
}

export async function getSubmissionHistory(
  query: SubmissionHistoryQuery,
  requesterId: string,
  requesterRole: "ADMIN" | "CANDIDATE"
) {
  if (
    requesterRole !== "ADMIN" &&
    query.userId &&
    query.userId !== requesterId
  ) {
    throw new Error("SUBMISSION_FORBIDDEN");
  }

  const where: Prisma.SubmissionWhereInput = {};

  if (requesterRole === "ADMIN") {
    if (query.userId) {
      where.userId = query.userId;
    }
  } else {
    where.userId = requesterId;
  }

  if (query.problemId) where.problemId = query.problemId;
  if (query.assessmentId) where.assessmentId = query.assessmentId;
  if (query.practiceOnly === "true") {
    where.assessmentId = null;
  } else if (query.practiceOnly === "false") {
    where.assessmentId = { not: null };
  }
  if (query.language) where.language = query.language;
  if (query.status) where.status = query.status;
  if (query.verdict) where.verdict = query.verdict;

  const skip = (query.page - 1) * query.limit;

  const [rows, total] = await prisma.$transaction([
    prisma.submission.findMany({
      where,
      select: {
        id: true,
        language: true,
        status: true,
        verdict: true,
        executionTimeMs: true,
        memoryUsedMb: true,
        assessmentId: true,
        createdAt: true,
        problem: {
          select: {
            id: true,
            title: true,
            slug: true,
            difficulty: true
          }
        },
        assessment: {
          select: {
            id: true,
            title: true
          }
        },
        ...(requesterRole === "ADMIN"
          ? {
              user: {
                select: {
                  id: true,
                  name: true
                }
              }
            }
          : {})
      },
      orderBy: {
        createdAt: "desc"
      },
      skip,
      take: query.limit
    }),
    prisma.submission.count({ where })
  ]);

  return {
    submissions: rows,
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages: Math.ceil(total / query.limit)
    }
  };
}
