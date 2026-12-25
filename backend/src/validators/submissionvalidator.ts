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

export const submissionHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
  problemId: z.string().uuid().optional(),
  assessmentId: z.string().uuid().optional(),
  userId: z.string().uuid().optional(),
  practiceOnly: z.enum(["true", "false"]).optional(),
  language: z.enum(["PYTHON", "JAVA", "CPP"]).optional(),
  status: z.enum(["QUEUED", "RUNNING", "COMPLETED", "FAILED"]).optional(),
  verdict: z.enum([
    "ACCEPTED",
    "WRONG_ANSWER",
    "TIME_LIMIT_EXCEEDED",
    "RUNTIME_ERROR",
    "COMPILATION_ERROR",
    "INTERNAL_ERROR"
  ]).optional()
}).strict();

export type SubmissionHistoryQuery = z.infer<
  typeof submissionHistoryQuerySchema
>;