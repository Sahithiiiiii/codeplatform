import { z } from "zod";

export const createSubmissionSchema = z.object({
  problemId: z.string().uuid(),

  language: z.enum(["PYTHON", "JAVA", "CPP"]),

  sourceCode: z.string().trim().min(1, "Source code cannot be empty").max(
    50000,
    "Source code is too large"
  ),

  assessmentId: z.string().uuid().optional()
}).strict();

export type CreateSubmissionInput = z.infer<
  typeof createSubmissionSchema
>;