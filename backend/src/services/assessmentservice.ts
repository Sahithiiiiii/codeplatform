
import { prisma } from "../config/prisma.js";
import type {
  CreateAssessmentInput,
  UpdateAssessmentInput
} from "../validators/assessmentvalidator.js";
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

export async function getAdminAssessments(input: {
  page: number;
  limit: number;
  status?: "DRAFT" | "PUBLISHED" | "CANCELLED";
}) {
  const skip = (input.page - 1) * input.limit;
  const where: Prisma.AssessmentWhereInput = input.status
    ? { status: input.status }
    : {};

  const [assessments, total] = await prisma.$transaction([
    prisma.assessment.findMany({
      where,
      select: {
        id: true,
        title: true,
        description: true,
        status: true,
        startsAt: true,
        endsAt: true,
        createdAt: true,
        updatedAt: true,
        createdBy: {
          select: {
            id: true,
            name: true
          }
        },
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
            participants: true,
            submissions: true,
            problems: true
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      },
      skip,
      take: input.limit
    }),
    prisma.assessment.count({ where })
  ]);

  return {
    assessments,
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit)
    }
  };
}

export async function updateAssessment(
  assessmentId: string,
  data: UpdateAssessmentInput
) {
  return prisma.$transaction(async (tx) => {
    const existing = await tx.assessment.findUnique({
      where: { id: assessmentId },
      select: {
        id: true,
        status: true,
        startsAt: true,
        endsAt: true
      }
    });

    if (!existing) {
      throw new Error("ASSESSMENT_NOT_FOUND");
    }

    if (existing.status === "CANCELLED") {
      throw new Error("ASSESSMENT_CANCELLED");
    }

    if (existing.status === "PUBLISHED" && data.problems) {
      throw new Error("ASSESSMENT_PROBLEMS_LOCKED");
    }

    const effectiveStartsAt =
      data.startsAt !== undefined
        ? data.startsAt
          ? new Date(data.startsAt)
          : null
        : existing.startsAt;
    const effectiveEndsAt =
      data.endsAt !== undefined
        ? data.endsAt
          ? new Date(data.endsAt)
          : null
        : existing.endsAt;

    if (effectiveStartsAt && effectiveEndsAt && effectiveEndsAt <= effectiveStartsAt) {
      throw new Error("INVALID_ASSESSMENT_SCHEDULE");
    }

    if (data.problems) {
      const problemIds = data.problems.map((p) => p.problemId);
      const found = await tx.problem.findMany({
        where: { id: { in: problemIds } },
        select: { id: true }
      });
      if (found.length !== problemIds.length) {
        throw new Error("ONE_OR_MORE_PROBLEMS_NOT_FOUND");
      }

      await tx.assessmentProblem.deleteMany({
        where: { assessmentId }
      });
      await tx.assessmentProblem.createMany({
        data: data.problems.map((p) => ({
          assessmentId,
          problemId: p.problemId,
          points: p.points,
          position: p.position
        }))
      });
    }

    return tx.assessment.update({
      where: { id: assessmentId },
      data: {
        ...(data.title !== undefined ? { title: data.title } : {}),
        ...(data.description !== undefined ? { description: data.description } : {}),
        ...(data.startsAt !== undefined
          ? { startsAt: data.startsAt ? new Date(data.startsAt) : null }
          : {}),
        ...(data.endsAt !== undefined
          ? { endsAt: data.endsAt ? new Date(data.endsAt) : null }
          : {})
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
          orderBy: { position: "asc" }
        }
      }
    });
  });
}

export async function cancelAssessment(assessmentId: string) {
  const [cancelled] = await prisma.assessment.updateManyAndReturn({
    where: {
      id: assessmentId,
      status: { in: ["DRAFT", "PUBLISHED"] }
    },
    data: {
      status: "CANCELLED"
    }
  });

  if (cancelled) {
    return cancelled;
  }

  const existing = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: { id: true, status: true }
  });

  if (!existing) {
    throw new Error("ASSESSMENT_NOT_FOUND");
  }

  throw new Error("ASSESSMENT_ALREADY_CANCELLED");
}

export async function getAssessmentParticipants(input: {
  assessmentId: string;
  page: number;
  limit: number;
}) {
  const existing = await prisma.assessment.findUnique({
    where: { id: input.assessmentId },
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      problems: {
        select: { points: true }
      }
    }
  });

  if (!existing) {
    throw new Error("ASSESSMENT_NOT_FOUND");
  }

  await expireOverdueParticipations({ assessmentId: input.assessmentId });

  const skip = (input.page - 1) * input.limit;

  const [participants, total] = await prisma.$transaction([
    prisma.assessmentParticipant.findMany({
      where: { assessmentId: input.assessmentId },
      select: {
        id: true,
        userId: true,
        status: true,
        totalScore: true,
        lastAcceptedAt: true,
        startedAt: true,
        submittedAt: true,
        createdAt: true,
        user: {
          select: {
            name: true,
            email: true
          }
        },
        _count: {
          select: {
            solves: true,
            submissions: true
          }
        }
      },
      orderBy: [
        { totalScore: "desc" },
        { lastAcceptedAt: { sort: "asc", nulls: "last" } },
        { createdAt: "asc" }
      ],
      skip,
      take: input.limit
    }),
    prisma.assessmentParticipant.count({
      where: { assessmentId: input.assessmentId }
    })
  ]);

  return {
    assessment: {
      id: existing.id,
      title: existing.title,
      status: existing.status,
      startsAt: existing.startsAt,
      endsAt: existing.endsAt,
      totalPoints: existing.problems.reduce((sum, p) => sum + p.points, 0),
      problemCount: existing.problems.length
    },
    participants: participants.map((p) => ({
      id: p.id,
      userId: p.userId,
      name: p.user.name,
      email: p.user.email,
      status: p.status,
      totalScore: p.totalScore,
      solvedCount: p._count.solves,
      submissionCount: p._count.submissions,
      lastAcceptedAt: p.lastAcceptedAt,
      startedAt: p.startedAt,
      submittedAt: p.submittedAt,
      joinedAt: p.createdAt
    })),
    pagination: {
      page: input.page,
      limit: input.limit,
      total,
      totalPages: Math.ceil(total / input.limit)
    }
  };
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

export async function expireOverdueParticipations(filter?: {
  assessmentId?: string;
  userId?: string;
}): Promise<number> {
  const now = new Date();
  const result = await prisma.assessmentParticipant.updateMany({
    where: {
      status: "IN_PROGRESS",
      ...(filter?.assessmentId ? { assessmentId: filter.assessmentId } : {}),
      ...(filter?.userId ? { userId: filter.userId } : {}),
      assessment: {
        endsAt: {
          not: null,
          lte: now
        }
      }
    },
    data: {
      status: "TIMED_OUT"
    }
  });

  return result.count;
}

export async function getMyAssessments(
  userId: string,
  page: number,
  limit: number
) {
  await expireOverdueParticipations({ userId });

  const skip = (page - 1) * limit;
  const where = { userId };

  const [participations, total] = await prisma.$transaction([
    prisma.assessmentParticipant.findMany({
      where,
      select: {
        id: true,
        assessmentId: true,
        status: true,
        totalScore: true,
        startedAt: true,
        submittedAt: true,
        createdAt: true,
        updatedAt: true,
        assessment: {
          select: {
            id: true,
            title: true,
            description: true,
            startsAt: true,
            endsAt: true,
            _count: {
              select: {
                problems: true
              }
            }
          }
        }
      },
      orderBy: {
        createdAt: "desc"
      },
      skip,
      take: limit
    }),
    prisma.assessmentParticipant.count({ where })
  ]);

  return {
    participations,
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
  const participantWhere = {
    assessmentId_userId: {
      assessmentId,
      userId
    }
  };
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

  const existingParticipation = await prisma.assessmentParticipant.findUnique({
    where: participantWhere,
    select: {
      id: true,
      assessmentId: true,
      userId: true,
      status: true,
      totalScore: true,
      createdAt: true
    }
  });

  if (existingParticipation) {
    return { participation: existingParticipation, created: false };
  }

  if (assessment.endsAt && assessment.endsAt <= new Date()) {
    throw new Error("ASSESSMENT_ALREADY_ENDED");
  }

  try {
    const participation = await prisma.assessmentParticipant.create({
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
    return { participation, created: true };
  } catch (error) {
    if (
      error instanceof Error &&
      "code" in error &&
      error.code === "P2002"
    ) {
      const existing = await prisma.assessmentParticipant.findUnique({
        where: participantWhere,
        select: {
          id: true,
          assessmentId: true,
          userId: true,
          status: true,
          totalScore: true,
          createdAt: true
        }
      });

      if (existing) return { participation: existing, created: false };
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

  if (participation.status === "SUBMITTED") {
    throw new Error("PARTICIPANT_SUBMITTED");
  }

  if (participation.status === "TIMED_OUT") {
    throw new Error("PARTICIPANT_TIMED_OUT");
  }

  if (participation.status !== "REGISTERED" && participation.status !== "IN_PROGRESS") {
    throw new Error("PARTICIPANT_CANNOT_START");
  }

  const now = new Date();
  if (
    participation.status === "IN_PROGRESS" &&
    participation.assessment.endsAt &&
    now >= participation.assessment.endsAt
  ) {
    await expireOverdueParticipations({ assessmentId, userId });
    throw new Error("PARTICIPANT_TIMED_OUT");
  }
  assertAssessmentCanStart(participation.assessment, now);

  const { assessment: _assessment, ...existingParticipation } = participation;
  if (participation.status === "IN_PROGRESS") {
    return existingParticipation;
  }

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

  if (currentParticipation.status === "SUBMITTED") {
    throw new Error("PARTICIPANT_SUBMITTED");
  }

  if (currentParticipation.status === "TIMED_OUT") {
    throw new Error("PARTICIPANT_TIMED_OUT");
  }

  const {
    assessment: currentAssessment,
    ...latestParticipation
  } = currentParticipation;

  if (currentParticipation.status === "IN_PROGRESS") {
    assertAssessmentCanStart(currentAssessment, new Date());
    return latestParticipation;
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
      status: true,
      assessment: {
        select: {
          endsAt: true
        }
      }
    }
  });

  if (!participation) {
    throw new Error("PARTICIPANT_NOT_FOUND");
  }

  assertParticipantCanSubmit(participation.status);

  if (participation.assessment.endsAt && new Date() >= participation.assessment.endsAt) {
    await expireOverdueParticipations({ assessmentId, userId });
    throw new Error("ASSESSMENT_ENDED");
  }

  const [submittedParticipation] =
    await prisma.assessmentParticipant.updateManyAndReturn({
      where: {
        assessmentId,
        userId,
        status: "IN_PROGRESS",
        OR: [
          { assessment: { endsAt: null } },
          { assessment: { endsAt: { gt: new Date() } } }
        ]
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

export async function getAssessmentLeaderboard(input: {
  assessmentId: string;
  requesterId: string;
  requesterRole: "ADMIN" | "CANDIDATE";
  page: number;
  limit: number;
}) {
  const { assessmentId, requesterId, requesterRole, page, limit } = input;

  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      title: true,
      status: true,
      startsAt: true,
      endsAt: true,
      problems: {
        select: {
          points: true
        }
      }
    }
  });

  if (!assessment) {
    throw new Error("ASSESSMENT_NOT_FOUND");
  }

  if (requesterRole !== "ADMIN" && assessment.status !== "PUBLISHED") {
    throw new Error("ASSESSMENT_NOT_AVAILABLE");
  }

  await expireOverdueParticipations({ assessmentId });

  const orderBy: Prisma.AssessmentParticipantOrderByWithRelationInput[] = [
    { totalScore: "desc" },
    { lastAcceptedAt: { sort: "asc", nulls: "last" } },
    { startedAt: { sort: "asc", nulls: "last" } },
    { createdAt: "asc" }
  ];

  const skip = (page - 1) * limit;

  const [participants, total] = await prisma.$transaction([
    prisma.assessmentParticipant.findMany({
      where: { assessmentId },
      select: {
        id: true,
        userId: true,
        status: true,
        totalScore: true,
        lastAcceptedAt: true,
        startedAt: true,
        submittedAt: true,
        user: {
          select: {
            name: true
          }
        },
        _count: {
          select: {
            solves: true
          }
        }
      },
      orderBy,
      skip,
      take: limit
    }),
    prisma.assessmentParticipant.count({
      where: { assessmentId }
    })
  ]);

  const leaderboard = participants.map((entry, index) => ({
    rank: skip + index + 1,
    participantId: entry.id,
    userId: entry.userId,
    name: entry.user.name,
    status: entry.status,
    totalScore: entry.totalScore,
    solvedCount: entry._count.solves,
    lastAcceptedAt: entry.lastAcceptedAt,
    startedAt: entry.startedAt,
    submittedAt: entry.submittedAt
  }));

  let myEntry: (typeof leaderboard)[number] | null =
    leaderboard.find((entry) => entry.userId === requesterId) ?? null;

  if (!myEntry) {
    const mine = await prisma.assessmentParticipant.findUnique({
      where: {
        assessmentId_userId: {
          assessmentId,
          userId: requesterId
        }
      },
      select: {
        id: true,
        userId: true,
        status: true,
        totalScore: true,
        lastAcceptedAt: true,
        startedAt: true,
        submittedAt: true,
        createdAt: true,
        user: {
          select: {
            name: true
          }
        },
        _count: {
          select: {
            solves: true
          }
        }
      }
    });

    if (mine) {
      const aheadCount = await prisma.assessmentParticipant.count({
        where: {
          assessmentId,
          OR: [
            { totalScore: { gt: mine.totalScore } },
            {
              totalScore: mine.totalScore,
              ...(mine.lastAcceptedAt
                ? {
                    lastAcceptedAt: {
                      not: null,
                      lt: mine.lastAcceptedAt
                    }
                  }
                : { lastAcceptedAt: { not: null } })
            },
            {
              totalScore: mine.totalScore,
              lastAcceptedAt: mine.lastAcceptedAt,
              startedAt: {
                not: null,
                ...(mine.startedAt ? { lt: mine.startedAt } : {})
              }
            },
            {
              totalScore: mine.totalScore,
              lastAcceptedAt: mine.lastAcceptedAt,
              startedAt: mine.startedAt,
              createdAt: { lt: mine.createdAt }
            }
          ]
        }
      });

      myEntry = {
        rank: aheadCount + 1,
        participantId: mine.id,
        userId: mine.userId,
        name: mine.user.name,
        status: mine.status,
        totalScore: mine.totalScore,
        solvedCount: mine._count.solves,
        lastAcceptedAt: mine.lastAcceptedAt,
        startedAt: mine.startedAt,
        submittedAt: mine.submittedAt
      };
    }
  }

  const totalPoints = assessment.problems.reduce(
    (sum, item) => sum + item.points,
    0
  );

  return {
    assessment: {
      id: assessment.id,
      title: assessment.title,
      status: assessment.status,
      startsAt: assessment.startsAt,
      endsAt: assessment.endsAt,
      totalPoints,
      problemCount: assessment.problems.length
    },
    leaderboard,
    myEntry,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit)
    }
  };
}

export async function getAssessmentById(
  assessmentId: string,
  requesterRole: "ADMIN" | "CANDIDATE"
) {
  const assessment = await prisma.assessment.findUnique({
    where: { id: assessmentId },
    select: {
      id: true,
      title: true,
      description: true,
      status: true,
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
    }
  });

  if (!assessment) {
    throw new Error("ASSESSMENT_NOT_FOUND");
  }

  if (requesterRole !== "ADMIN" && assessment.status !== "PUBLISHED") {
    throw new Error("ASSESSMENT_NOT_AVAILABLE");
  }

  return assessment;
}
