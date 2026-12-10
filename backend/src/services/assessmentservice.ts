
import { prisma } from "../config/prisma.js";
import type { CreateAssessmentInput } from "../validators/assessmentvalidator.js";
import { Prisma } from "../generated/prisma/client.js";
export async function createAssessment(
  data: CreateAssessmentInput,
  adminId: string
) {
  const assessment = await prisma.$transaction(async (tx) => {
    // 1. Check whether all selected problems exist.
    const problemIds = data.problems.map(
      (problem) => problem.problemId
    );

    const existingProblems = await tx.problem.findMany({
      where: {
        id: {
          in: problemIds
        }
      },
      select: {
        id: true
      }
    });

    if (existingProblems.length !== problemIds.length) {
      throw new Error("ONE_OR_MORE_PROBLEMS_NOT_FOUND");
    }

    // 2. Create assessment and attach its problems.
    return tx.assessment.create({
      data: {
        title: data.title,
        description: data.description,
        startsAt: data.startsAt ? new Date(data.startsAt) : null,
        endsAt: data.endsAt ? new Date(data.endsAt) : null,
        createdById: adminId,

        problems: {
          create: data.problems.map((problem) => ({
            problemId: problem.problemId,
            points: problem.points,
            position: problem.position
          }))
        }
      },
      include: {
        problems: {
          include: {
            problem: {
              select: {
                id: true,
                title: true,
                slug: true,
                difficulty: true
              }
            }
          },
          orderBy: {
            position: "asc"
          }
        }
      }
    });
  });

  return assessment;
}

export async function publishAssessment(assessmentId: string) {
  const [assessment] = await prisma.assessment.updateManyAndReturn({
    where: {
      id: assessmentId,
      status: "DRAFT"
    },
    data: {
      status: "PUBLISHED"
    }
  });

  if (assessment) {
    return assessment;
  }

  const existingAssessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      status: true
    }
  });

  if (!existingAssessment) {
    throw new Error("ASSESSMENT_NOT_FOUND");
  }

  throw new Error("ASSESSMENT_NOT_DRAFT");
}

export async function getPublishedAssessments(
  page: number,
  limit: number
) {
  const skip = (page - 1) * limit;

  const [assessments, total] = await prisma.$transaction([
    prisma.assessment.findMany({
      where: {
        status: "PUBLISHED"
      },
      select: {
        id: true,
        title: true,
        description: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,

        problems: {
          select: {
            points: true,
            position: true,
            problem: {
              select: {
                id: true,
                title: true,
                slug: true,
                difficulty: true
              }
            }
          },
          orderBy: {
            position: "asc"
          }
        },

        _count: {
          select: {
            participants: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      },
      skip,
      take: limit
    }),

    prisma.assessment.count({
      where: {
        status: "PUBLISHED"
      }
    })
  ]);

  return {
    assessments,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}
export async function joinAssessment(
  assessmentId: string,
  userId: string
) {
  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      status: true,
      endsAt: true
    }
  });

  if (!assessment) {
    throw new Error("ASSESSMENT_NOT_FOUND");
  }

  if (assessment.status !== "PUBLISHED") {
    throw new Error("ASSESSMENT_NOT_AVAILABLE");
  }

  if (assessment.endsAt && assessment.endsAt <= new Date()) {
    throw new Error("ASSESSMENT_ALREADY_ENDED");
  }

  try {
    return await prisma.assessmentParticipant.create({
      data: {
        assessmentId,
        userId
      },
      select: {
        id: true,
        assessmentId: true,
        userId: true,
        status: true,
        totalScore: true,
        createdAt: true
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const existing = await prisma.assessmentParticipant.findUnique({
        where: {
          assessmentId_userId: {
            assessmentId,
            userId
          }
        },
        select: {
          id: true,
          assessmentId: true,
          userId: true,
          status: true,
          totalScore: true,
          createdAt: true
        }
      });

      if (existing) return existing;
    }

    throw error;
  }
}