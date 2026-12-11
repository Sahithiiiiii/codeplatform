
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
export async function startAssessment(
  assessmentId: string,
  userId: string
) {
  const participationSelect = {
    id: true,
    assessmentId: true,
    userId: true,
    status: true,
    startedAt: true,
    submittedAt: true,
    totalScore: true,
    createdAt: true,
    updatedAt: true
  } as const;

  const participation = await prisma.assessmentParticipant.findUnique({
    where: {
      assessmentId_userId: {
        assessmentId,
        userId
      }
    },
    select: {
      ...participationSelect,
      assessment: {
        select: {
          status: true,
          startsAt: true,
          endsAt: true
        }
      }
    }
  });

  if (!participation) {
    throw new Error("PARTICIPANT_NOT_FOUND");
  }

  const { assessment, ...existingParticipation } = participation;

  // An already-started candidate should not get a new start time.
  if (participation.status === "IN_PROGRESS") {
    return existingParticipation;
  }

  if (participation.status === "SUBMITTED") {
    throw new Error("PARTICIPANT_SUBMITTED");
  }

  if (participation.status === "TIMED_OUT") {
    throw new Error("PARTICIPANT_TIMED_OUT");
  }

  if (participation.status !== "REGISTERED") {
    throw new Error("PARTICIPANT_CANNOT_START");
  }

  const now = new Date();

  assertAssessmentCanStart(assessment, now);

  // Atomic conditional update prevents concurrent requests
  // from resetting the candidate's startedAt.
  const [startedParticipation] =
    await prisma.assessmentParticipant.updateManyAndReturn({
      where: {
        assessmentId,
        userId,
        status: "REGISTERED"
      },
      data: {
        status: "IN_PROGRESS",
        startedAt: now
      },
      select: participationSelect
    });

  if (startedParticipation) {
    return startedParticipation;
  }

  // Another request may have started the assessment first.
  const currentParticipation =
    await prisma.assessmentParticipant.findUnique({
      where: {
        assessmentId_userId: {
          assessmentId,
          userId
        }
      },
      select: {
        ...participationSelect,
        assessment: {
          select: {
            status: true,
            startsAt: true,
            endsAt: true
          }
        }
      }
    });

  if (!currentParticipation) {
    throw new Error("PARTICIPANT_NOT_FOUND");
  }

  const {
    assessment: currentAssessment,
    ...latestParticipation
  } = currentParticipation;

  if (currentParticipation.status === "IN_PROGRESS") {
    return latestParticipation;
  }

  if (currentParticipation.status === "SUBMITTED") {
    throw new Error("PARTICIPANT_SUBMITTED");
  }

  if (currentParticipation.status === "TIMED_OUT") {
    throw new Error("PARTICIPANT_TIMED_OUT");
  }

  if (currentParticipation.status !== "REGISTERED") {
    throw new Error("PARTICIPANT_CANNOT_START");
  }

  assertAssessmentCanStart(currentAssessment, new Date());

  throw new Error("PARTICIPANT_CANNOT_START");
}

export async function submitAssessment(
  assessmentId: string,
  userId: string
) {
  const participationSelect = {
    id: true,
    assessmentId: true,
    userId: true,
    status: true,
    startedAt: true,
    submittedAt: true,
    totalScore: true,
    createdAt: true,
    updatedAt: true
  } as const;

  const participation = await prisma.assessmentParticipant.findUnique({
    where: {
      assessmentId_userId: {
        assessmentId,
        userId
      }
    },
    select: {
      status: true
    }
  });

  if (!participation) {
    throw new Error("PARTICIPANT_NOT_FOUND");
  }

  assertParticipantCanSubmit(participation.status);

  const [submittedParticipation] =
    await prisma.assessmentParticipant.updateManyAndReturn({
      where: {
        assessmentId,
        userId,
        status: "IN_PROGRESS"
      },
      data: {
        status: "SUBMITTED",
        submittedAt: new Date()
      },
      select: participationSelect
    });

  if (submittedParticipation) {
    return submittedParticipation;
  }

  // Re-read only when the conditional update loses a race.
  const currentParticipation = await prisma.assessmentParticipant.findUnique({
    where: {
      assessmentId_userId: {
        assessmentId,
        userId
      }
    },
    select: {
      status: true
    }
  });

  if (!currentParticipation) {
    throw new Error("PARTICIPANT_NOT_FOUND");
  }

  assertParticipantCanSubmit(currentParticipation.status);
  throw new Error("PARTICIPANT_CANNOT_SUBMIT");
}

function assertParticipantCanSubmit(status: string) {
  if (status === "SUBMITTED") {
    throw new Error("PARTICIPANT_ALREADY_SUBMITTED");
  }

  if (status === "TIMED_OUT") {
    throw new Error("PARTICIPANT_TIMED_OUT");
  }

  if (status === "REGISTERED") {
    throw new Error("PARTICIPANT_NOT_STARTED");
  }

  if (status !== "IN_PROGRESS") {
    throw new Error("PARTICIPANT_CANNOT_SUBMIT");
  }
}

function assertAssessmentCanStart(
  assessment: {
    status: string;
    startsAt: Date | null;
    endsAt: Date | null;
  },
  now: Date
) {
  if (assessment.status !== "PUBLISHED") {
    throw new Error("ASSESSMENT_NOT_AVAILABLE");
  }

  if (assessment.startsAt && now < assessment.startsAt) {
    throw new Error("ASSESSMENT_NOT_STARTED");
  }

  if (assessment.endsAt && now >= assessment.endsAt) {
    throw new Error("ASSESSMENT_ENDED");
  }
}