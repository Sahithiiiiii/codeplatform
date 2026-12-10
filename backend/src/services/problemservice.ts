
import { prisma } from "../config/prisma.js";
import type { CreateProblemInput } from "../validators/problemvalidator.js";
import type { UpdateProblemInput } from "../validators/problemvalidator.js";
export async function createProblem(
    data: CreateProblemInput,
    adminId: string
) {
    const problem = await prisma.$transaction(async (tx) => {
        return tx.problem.create({
            data: {
                title: data.title,
                slug: data.slug,
                description: data.description,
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
                }
            },
            include: {
                testCases: true
            }
        });
    });

    return problem;
}

export async function getAllProblems() {
    return prisma.problem.findMany({
        select: {
            id: true,
            title: true,
            slug: true,
            description: true,
            difficulty: true,
            timeLimitMs: true,
            memoryLimitMb: true,
            createdAt: true
        },
        orderBy: {
            createdAt: "desc"
        }
    });
}


export async function getProblemById(id: string) {
    return prisma.problem.findUnique({
        where: { id },
        select: {
            id: true,
            title: true,
            slug: true,
            description: true,
            difficulty: true,
            timeLimitMs: true,
            memoryLimitMb: true,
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
}

export async function updateProblem(
  id: string,
  data: UpdateProblemInput
) {
  const { testCases, ...problemFields } = data;

  return prisma.problem.update({
    where: { id },
    data: {
      ...problemFields,

      ...(testCases !== undefined
        ? {
            testCases: {
              deleteMany: {},
              create: testCases.map((testCase) => ({
                input: testCase.input,
                expectedOutput: testCase.expectedOutput,
                isHidden: testCase.isHidden,
                position: testCase.position
              }))
            }
          }
        : {})
    },
    include: {
      testCases: true
    }
  });
}
