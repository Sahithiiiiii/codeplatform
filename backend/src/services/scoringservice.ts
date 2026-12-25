import { prisma } from "../config/prisma.js";
import type { EvaluationResult } from "../execution/evaluator.js";

export interface PersistEvaluationOutcome {
  persisted: boolean;
  alreadyFinalized: boolean;
  pointsAwarded: number;
}

export async function persistSubmissionEvaluation(
  submissionId: string,
  evaluation: EvaluationResult
): Promise<PersistEvaluationOutcome> {
  return prisma.$transaction(async (tx) => {
    const completed = await tx.submission.updateManyAndReturn({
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
      },
      select: {
        id: true,
        problemId: true,
        assessmentId: true,
        participantId: true,
        createdAt: true
      }
    });

    if (completed.length !== 1) {
      const current = await tx.submission.findUnique({
        where: { id: submissionId },
        select: { status: true }
      });

      if (current?.status === "COMPLETED" || current?.status === "FAILED") {
        return {
          persisted: false,
          alreadyFinalized: true,
          pointsAwarded: 0
        };
      }

      throw new Error("SUBMISSION_RESULT_NOT_SAVED");
    }

    const submission = completed[0];
    let pointsAwarded = 0;

    if (
      evaluation.verdict === "ACCEPTED" &&
      submission.assessmentId &&
      submission.participantId
    ) {
      const assessmentProblem = await tx.assessmentProblem.findUnique({
        where: {
          assessmentId_problemId: {
            assessmentId: submission.assessmentId,
            problemId: submission.problemId
          }
        },
        select: {
          points: true
        }
      });

      if (assessmentProblem) {
        // skipDuplicates ensures PostgreSQL does not abort the transaction on a
        // concurrent duplicate solve; only the single winning attempt gets count === 1.
        const inserted = await tx.assessmentSolve.createMany({
          data: [
            {
              assessmentId: submission.assessmentId,
              participantId: submission.participantId,
              problemId: submission.problemId,
              submissionId: submission.id,
              pointsAwarded: assessmentProblem.points,
              solvedAt: submission.createdAt
            }
          ],
          skipDuplicates: true
        });

        if (inserted.count === 1) {
          pointsAwarded = assessmentProblem.points;

          await tx.assessmentParticipant.update({
            where: {
              id: submission.participantId
            },
            data: {
              totalScore: {
                increment: assessmentProblem.points
              }
            }
          });

          // Track the latest accepted submission time (by submission createdAt,
          // not worker completion time) so tie-breaking is fair under queue bursts.
          await tx.assessmentParticipant.updateMany({
            where: {
              id: submission.participantId,
              OR: [
                { lastAcceptedAt: null },
                { lastAcceptedAt: { lt: submission.createdAt } }
              ]
            },
            data: {
              lastAcceptedAt: submission.createdAt
            }
          });
        }
      }
    }

    return {
      persisted: true,
      alreadyFinalized: false,
      pointsAwarded
    };
  });
}
