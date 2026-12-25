
import { z } from "zod";

export const assessmentIdSchema = z.string().uuid();

export const assessmentPaginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10)
});

const dateTimeSchema = z.string().refine(
  (value) =>
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    !Number.isNaN(Date.parse(value)),
  {
    message: "Date must be a valid ISO 8601 datetime with timezone"
  }
);

const assessmentProblemSchema = z.object({
  problemId: z.string().uuid(),
  points: z.number().int().positive().default(100),
  position: z.number().int().positive()
});

export const createAssessmentSchema = z.object({
  title: z.string().trim().min(3).max(150),

  description: z.string().trim().max(2000).optional(),

  startsAt: dateTimeSchema.optional(),

  endsAt: dateTimeSchema.optional(),

  problems: z.array(assessmentProblemSchema).min(1)
}).strict().superRefine((data, ctx) => {
  if (data.startsAt && data.endsAt) {
    if (new Date(data.endsAt) <= new Date(data.startsAt)) {
      ctx.addIssue({
        code: "custom",
        message: "End time must be after start time",
        path: ["endsAt"]
      });
    }
  }

  const problemIds = data.problems.map(problem => problem.problemId);

  if (new Set(problemIds).size !== problemIds.length) {
    ctx.addIssue({
      code: "custom",
      message: "A problem cannot be added more than once",
      path: ["problems"]
    });
  }

  const positions = data.problems.map(problem => problem.position);

  if (new Set(positions).size !== positions.length) {
    ctx.addIssue({
      code: "custom",
      message: "Problem positions must be unique",
      path: ["problems"]
    });
  }
});

export type CreateAssessmentInput =
  z.infer<typeof createAssessmentSchema>;

export const adminAssessmentQuerySchema = assessmentPaginationSchema.extend({
  status: z.enum(["DRAFT", "PUBLISHED", "CANCELLED"]).optional()
});

export const updateAssessmentSchema = z.object({
  title: z.string().trim().min(3).max(150).optional(),
  description: z.string().trim().max(2000).nullable().optional(),
  startsAt: dateTimeSchema.nullable().optional(),
  endsAt: dateTimeSchema.nullable().optional(),
  problems: z.array(assessmentProblemSchema).min(1).optional()
}).strict().refine(
  (data) => Object.keys(data).length > 0,
  { message: "At least one field must be provided" }
).superRefine((data, ctx) => {
  if (data.startsAt && data.endsAt) {
    if (new Date(data.endsAt) <= new Date(data.startsAt)) {
      ctx.addIssue({
        code: "custom",
        message: "End time must be after start time",
        path: ["endsAt"]
      });
    }
  }

  if (data.problems) {
    const problemIds = data.problems.map((problem) => problem.problemId);
    if (new Set(problemIds).size !== problemIds.length) {
      ctx.addIssue({
        code: "custom",
        message: "A problem cannot be added more than once",
        path: ["problems"]
      });
    }

    const positions = data.problems.map((problem) => problem.position);
    if (new Set(positions).size !== positions.length) {
      ctx.addIssue({
        code: "custom",
        message: "Problem positions must be unique",
        path: ["problems"]
      });
    }
  }
});

export type UpdateAssessmentInput =
  z.infer<typeof updateAssessmentSchema>;

