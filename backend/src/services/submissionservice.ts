
import { prisma } from "../config/prisma.js";
import type { CreateSubmissionInput } from "../validators/submissionvalidator.js";

export async function createSubmission(
  data: CreateSubmissionInput,
  userId: string
) {
  const submission = await prisma.$transaction(async (tx) => {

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

  return submission;
}
