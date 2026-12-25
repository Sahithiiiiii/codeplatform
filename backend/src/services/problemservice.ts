
import { prisma } from "../config/prisma.js";
import { CACHE_KEYS, cacheDelete, cacheGetJson, cacheSetJson } from "../config/cache.js";
import { Prisma } from "../generated/prisma/client.js";
import type {
    CreateProblemInput,
    ProblemListQuery,
    UpdateProblemInput
} from "../validators/problemvalidator.js";
export async function createProblem(
    data: CreateProblemInput,
    adminId: string
) {
    const uniqueTopicIds = [...new Set(data.topicIds ?? [])];
    const problem = await prisma.$transaction(async (tx) => {
        return tx.problem.create({
            data: {
                title: data.title,
                slug: data.slug,
                description: data.description,
                inputFormat: data.inputFormat ?? null,
                outputFormat: data.outputFormat ?? null,
                constraints: data.constraints ?? null,
                starterCode: data.starterCode === null ? Prisma.JsonNull : (data.starterCode ?? undefined),
                difficulty: data.difficulty,
                timeLimitMs: data.timeLimitMs,
                memoryLimitMb: data.memoryLimitMb,

                createdById: adminId,

                testCases: {
                    create: data.testCases.map((testCase) => ({
                        input: testCase.input,
                        expectedOutput: testCase.expectedOutput,
                        isHidden: testCase.isHidden,
                        position: testCase.position
                    }))
                },

                ...(uniqueTopicIds.length > 0
                    ? {
                        topics: {
                            create: uniqueTopicIds.map((topicId) => ({ topicId }))
                        }
                    }
                    : {})
            },
            include: {
                testCases: true,
                topics: {
                    select: {
                        topic: {
                            select: { id: true, name: true, slug: true }
                        }
                    }
                }
            }
        });
    });

    return {
        ...problem,
        topics: problem.topics.map((pt) => pt.topic)
    };
}

export function buildCandidateVisibleProblemWhere(
    userId: string
): Prisma.ProblemWhereInput {
    return {
        OR: [
            { assessments: { none: {} } },
            {
                assessments: {
                    some: {
                        assessment: {
                            status: "PUBLISHED",
                            participants: {
                                some: {
                                    userId,
                                    status: {
                                        in: ["IN_PROGRESS", "SUBMITTED", "TIMED_OUT"]
                                    }
                                }
                            }
                        }
                    }
                }
            }
        ]
    };
}

export async function isProblemVisibleToCandidate(
    problemId: string,
    userId: string
): Promise<boolean> {
    const visible = await prisma.problem.findFirst({
        where: {
            id: problemId,
            ...buildCandidateVisibleProblemWhere(userId)
        },
        select: { id: true }
    });
    return Boolean(visible);
}

export async function getAllProblems(
    query?: Partial<ProblemListQuery>,
    viewer?: { userId: string; role: "CANDIDATE" | "ADMIN" }
) {
    const page = query?.page ?? 1;
    const limit = query?.limit ?? 50;
    const skip = (page - 1) * limit;

    const conditions: Prisma.ProblemWhereInput[] = [];
    if (viewer?.role === "CANDIDATE") {
        conditions.push(buildCandidateVisibleProblemWhere(viewer.userId));
    }
    if (query?.difficulty) {
        conditions.push({ difficulty: query.difficulty });
    }
    if (query?.topic) {
        conditions.push({
            topics: {
                some: {
                    topic: {
                        slug: query.topic
                    }
                }
            }
        });
    }
    if (query?.search) {
        conditions.push({
            OR: [
                { title: { contains: query.search, mode: "insensitive" } },
                { slug: { contains: query.search, mode: "insensitive" } },
                { description: { contains: query.search, mode: "insensitive" } }
            ]
        });
    }
    const where: Prisma.ProblemWhereInput =
        conditions.length > 0 ? { AND: conditions } : {};

    const [problems, total] = await prisma.$transaction([
        prisma.problem.findMany({
            where,
            select: {
                id: true,
                title: true,
                slug: true,
                description: true,
                difficulty: true,
                timeLimitMs: true,
                memoryLimitMb: true,
                createdAt: true,
                topics: {
                    select: {
                        topic: {
                            select: { id: true, name: true, slug: true }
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
        prisma.problem.count({ where })
    ]);

    return {
        problems: problems.map((p) => ({
            ...p,
            topics: p.topics.map((pt) => pt.topic)
        })),
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit)
        }
    };
}


export async function getProblemById(
    id: string,
    viewer?: { userId: string; role: "CANDIDATE" | "ADMIN" }
) {
    if (viewer?.role === "CANDIDATE") {
        const visible = await isProblemVisibleToCandidate(id, viewer.userId);
        if (!visible) return null;
    }

    const cacheKey = CACHE_KEYS.publicProblem(id);
    const cached = await cacheGetJson<Record<string, unknown>>(cacheKey);
    if (cached) return cached;

    const problem = await prisma.problem.findUnique({
        where: { id },
        select: {
            id: true,
            title: true,
            slug: true,
            description: true,
            inputFormat: true,
            outputFormat: true,
            constraints: true,
            starterCode: true,
            difficulty: true,
            timeLimitMs: true,
            memoryLimitMb: true,
            topics: {
                select: {
                    topic: {
                        select: { id: true, name: true, slug: true }
                    }
                }
            },
            testCases: {
                where: {
                    isHidden: false
                },
                select: {
                    id: true,
                    input: true,
                    expectedOutput: true,
                    position: true
                },
                orderBy: {
                    position: "asc"
                }
            }
        }
    });
    if (!problem) return null;
    const formatted = {
        ...problem,
        topics: problem.topics.map((pt) => pt.topic)
    };
    await cacheSetJson(cacheKey, formatted, 60);
    return formatted;
}

export async function getAdminProblemById(id: string) {
    const problem = await prisma.problem.findUnique({
        where: { id },
        select: {
            id: true,
            title: true,
            slug: true,
            description: true,
            inputFormat: true,
            outputFormat: true,
            constraints: true,
            starterCode: true,
            difficulty: true,
            timeLimitMs: true,
            memoryLimitMb: true,
            topics: {
                select: {
                    topic: {
                        select: { id: true, name: true, slug: true }
                    }
                }
            },
            testCases: {
                select: {
                    id: true,
                    input: true,
                    expectedOutput: true,
                    isHidden: true,
                    position: true
                },
                orderBy: {
                    position: "asc"
                }
            }
        }
    });
    if (!problem) return null;
    return {
        ...problem,
        topics: problem.topics.map((pt) => pt.topic)
    };
}

export class ProblemTestCaseUpdateError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ProblemTestCaseUpdateError";
    }
}

export class InvalidProblemTestCaseIdError extends ProblemTestCaseUpdateError {
    constructor() {
        super("A test case ID does not belong to this problem");
        this.name = "InvalidProblemTestCaseIdError";
    }
}

export class DuplicateProblemTestCasePositionError extends ProblemTestCaseUpdateError {
    constructor() {
        super("Test case positions must be unique across the problem");
        this.name = "DuplicateProblemTestCasePositionError";
    }
}

export class ProblemMustHaveTestCaseError extends ProblemTestCaseUpdateError {
    constructor() {
        super("A problem must have at least one test case");
        this.name = "ProblemMustHaveTestCaseError";
    }
}

export async function updateProblem(
  id: string,
  data: UpdateProblemInput
) {
  const { testCases, removeTestCaseIds = [], topicIds, starterCode, ...problemFields } = data;

  const updated = await prisma.$transaction(async (tx) => {
    await tx.problem.update({
      where: { id },
      data: {
        ...problemFields,
        ...(starterCode !== undefined
          ? { starterCode: starterCode === null ? Prisma.JsonNull : starterCode }
          : {})
      }
    });

    if (topicIds !== undefined) {
      const uniqueTopicIds = [...new Set(topicIds)];
      await tx.problemTopic.deleteMany({ where: { problemId: id } });
      if (uniqueTopicIds.length > 0) {
        await tx.problemTopic.createMany({
          data: uniqueTopicIds.map((topicId) => ({ problemId: id, topicId }))
        });
      }
    }

    if ((testCases?.length ?? 0) > 0 || removeTestCaseIds.length > 0) {
      const currentTestCases = await tx.testCase.findMany({
        where: { problemId: id },
        select: { id: true, position: true }
      });
      const currentIds = new Set(currentTestCases.map((testCase) => testCase.id));
      const updatesById = new Map<string, NonNullable<UpdateProblemInput["testCases"]>[number]>();
      for (const testCase of testCases ?? []) {
        if (testCase.id) updatesById.set(testCase.id, testCase);
      }
      const requestedIds = [
        ...updatesById.keys(),
        ...removeTestCaseIds
      ];

      if (requestedIds.some((testCaseId) => !currentIds.has(testCaseId))) {
        throw new InvalidProblemTestCaseIdError();
      }

      const removedIds = new Set(removeTestCaseIds);
      const finalPositions = currentTestCases
        .filter((testCase) => !removedIds.has(testCase.id))
        .map((testCase) => updatesById.get(testCase.id)?.position ?? testCase.position);
      finalPositions.push(
        ...(testCases ?? [])
          .filter((testCase) => !testCase.id)
          .map((testCase) => testCase.position)
      );

      if (finalPositions.length === 0) {
        throw new ProblemMustHaveTestCaseError();
      }
      if (new Set(finalPositions).size !== finalPositions.length) {
        throw new DuplicateProblemTestCasePositionError();
      }

      const minimumPosition = Math.min(0, ...currentTestCases.map((testCase) => testCase.position));
      for (const [index, testCase] of currentTestCases.entries()) {
        await tx.testCase.update({
          where: { id: testCase.id },
          data: { position: minimumPosition - index - 1 }
        });
      }

      if (removeTestCaseIds.length > 0) {
        await tx.testCase.deleteMany({
          where: { problemId: id, id: { in: removeTestCaseIds } }
        });
      }

      for (const currentTestCase of currentTestCases) {
        if (removedIds.has(currentTestCase.id)) continue;
        const testCase = updatesById.get(currentTestCase.id);
        if (!testCase) {
          await tx.testCase.update({
            where: { id: currentTestCase.id },
            data: { position: currentTestCase.position }
          });
          continue;
        }

        const { input, expectedOutput, isHidden, position } = testCase;
        await tx.testCase.update({
          where: { id: currentTestCase.id },
          data: { input, expectedOutput, isHidden, position }
        });
      }

      for (const testCase of testCases ?? []) {
        if (testCase.id) continue;
        const { input, expectedOutput, isHidden, position } = testCase;
        await tx.testCase.create({
          data: { problemId: id, input, expectedOutput, isHidden, position }
        });
      }
    }

    return tx.problem.findUniqueOrThrow({
      where: { id },
      include: {
        testCases: {
          orderBy: { position: "asc" }
        },
        topics: {
          select: {
            topic: {
              select: { id: true, name: true, slug: true }
            }
          }
        }
      }
    });
  });

  await cacheDelete(CACHE_KEYS.publicProblem(id));

  return {
    ...updated,
    topics: updated.topics.map((pt) => pt.topic)
  };
}
