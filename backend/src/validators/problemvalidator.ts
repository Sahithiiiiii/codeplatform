
import { z } from "zod";

const testCaseSchema = z.object({
    input: z.string(),
    expectedOutput: z.string(),
    isHidden: z.boolean().default(false),
    position: z.number().int().positive()
});

export const createProblemSchema = z.object({
    title: z.string().trim().min(3).max(150),

    slug: z.string()
        .trim()
        .min(3)
        .max(160)
        .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),

    description: z.string().trim().min(10),

    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]),

    timeLimitMs: z.number().int().min(100).max(10000)
        .default(2000),

    memoryLimitMb: z.number().int().min(16).max(1024)
        .default(256),

    testCases: z.array(testCaseSchema).min(1)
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

    difficulty: z.enum(["EASY", "MEDIUM", "HARD"]).optional(),

    timeLimitMs: z.number().int().min(100).max(10000).optional(),

    memoryLimitMb: z.number().int().min(16).max(1024).optional(),

    testCases: z.array(testCaseSchema).min(1).optional()
}).strict().refine(
    (data) => Object.keys(data).length > 0,
    { message: "At least one field must be provided" }
).superRefine((data, ctx) => {
    if (!data.testCases) return;

    const positions = data.testCases.map(tc => tc.position);

    if (new Set(positions).size !== positions.length) {
        ctx.addIssue({
            code: "custom",
            message: "Test case positions must be unique",
            path: ["testCases"]
        });
    }
});

export type UpdateProblemInput = z.infer<typeof updateProblemSchema>;
