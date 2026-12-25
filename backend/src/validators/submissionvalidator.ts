import { z } from "zod";

const MAX_SUBMISSION_SOURCE_BYTES = 50_000;

export const createSubmissionSchema = z.object({
  problemId: z.string().uuid(),

  language: z.enum(["PYTHON", "JAVA", "CPP"]),

  sourceCode: z
    .string()
    .refine(
      (value) => value.trim().length > 0,
      "Source code cannot be empty"
    )
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= MAX_SUBMISSION_SOURCE_BYTES,
      "Source code is too large"
    ),

  assessmentId: z.string().uuid().optional()
}).strict();

export type CreateSubmissionInput = z.infer<
  typeof createSubmissionSchema
>;