
import { z } from "zod";

const createTestCaseSchema = z.object({
    input: z.string(),
    expectedOutput: z.string(),
    isHidden: z.boolean().default(false),
    position: z.number().int().positive()
});

const updateTestCaseSchema = z.object({
    input: z.string(),
    expectedOutput: z.string(),
    isHidden: z.boolean(),
    position: z.number().int().positive(),
    id: z.string().uuid().optional()
});

const starterCodeSchema = z
    .object({
        PYTHON: z.string().optional(),
        JAVA: z.string().optional(),
        CPP: z.string().optional()
    })
    .partial()
    .optional();

export const createProblemSchema = z.object({
    title: z.string().trim().min(3).max(150),

    slug: z.string()
        .trim()
        .min(3)
        .max(160)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

    description: z.string().trim().min(10),

    inputFormat: z.string().trim().max(4000).nullable().optional(),
    outputFormat: z.string().trim().max(4000).nullable().optional(),
    constraints: z.string().trim().max(4000).nullable().optional(),
    starterCode: starterCodeSchema.nullable(),
    topicIds: z.array(z.string().uuid()).max(10).optional(),

    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),

    timeLimitMs: z.number().int().min(100).max(10000)
        .default(2000),

    memoryLimitMb: z.number().int().min(16).max(1024)
        .default(256),

    testCases: z.array(createTestCaseSchema).min(1)
}).superRefine((data, ctx) => {
    const positions = data.testCases.map(tc => tc.position);

    if (new Set(positions).size !== positions.length) {
        ctx.addIssue({
            code: "custom",
            message: "Test case positions must be unique",
            path: ["testCases"]
        });
    }
});

export type CreateProblemInput = z.infer<typeof createProblemSchema>;

export const updateProblemSchema = z.object({
    title: z.string().trim().min(3).max(150).optional(),

    slug: z.string()
        .trim()
        .min(3)
        .max(160)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
        .optional(),

    description: z.string().trim().min(10).optional(),

    inputFormat: z.string().trim().max(4000).nullable().optional(),
    outputFormat: z.string().trim().max(4000).nullable().optional(),
    constraints: z.string().trim().max(4000).nullable().optional(),
    starterCode: starterCodeSchema.nullable().optional(),
    topicIds: z.array(z.string().uuid()).max(10).optional(),

    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),

    timeLimitMs: z.number().int().min(100).max(10000).optional(),

    memoryLimitMb: z.number().int().min(16).max(1024).optional(),

    testCases: z.array(updateTestCaseSchema).optional(),
    removeTestCaseIds: z.array(z.string().uuid()).min(1).optional()
}).strict().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field must be provided" }
).superRefine((data, ctx) => {
    if (data.testCases) {
        const positions = data.testCases.map(testCase => testCase.position);
        if (new Set(positions).size !== positions.length) {
            ctx.addIssue({
                code: "custom",
                message: "Test case positions must be unique",
                path: ["testCases"]
            });
        }

        const ids = data.testCases.flatMap(testCase => testCase.id ? [testCase.id] : []);
        if (new Set(ids).size !== ids.length) {
            ctx.addIssue({
                code: "custom",
                message: "Test case IDs must be unique",
                path: ["testCases"]
            });
        }
    }

    if (data.removeTestCaseIds) {
        if (new Set(data.removeTestCaseIds).size !== data.removeTestCaseIds.length) {
            ctx.addIssue({
                code: "custom",
                message: "Test case IDs to remove must be unique",
                path: ["removeTestCaseIds"]
            });
        }

        const submittedIds = new Set(
            data.testCases?.flatMap(testCase => testCase.id ? [testCase.id] : []) ?? []
        );
        if (data.removeTestCaseIds.some(id => submittedIds.has(id))) {
            ctx.addIssue({
                code: "custom",
                message: "A test case cannot be updated and removed in the same request",
                path: ["removeTestCaseIds"]
            });
        }
    }
});

export type UpdateProblemInput = z.infer<typeof updateProblemSchema>;

export const problemListQuerySchema = z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(50),
    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),
    topic: z.string().trim().max(80).optional(),
    search: z.string().trim().max(120).optional()
});

export type ProblemListQuery = z.infer<typeof problemListQuerySchema>;
