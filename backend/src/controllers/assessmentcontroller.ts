
import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import {
  assessmentPaginationSchema,
  assessmentIdSchema,
  createAssessmentSchema
} from "../validators/assessmentvalidator.js";
import {
  createAssessment,
  getMyAssessments,
  getPublishedAssessments,
  joinAssessment,
  publishAssessment,
  startAssessment,
  submitAssessment
} from "../services/assessmentservice.js";

export async function createAssessmentController(
  req: Request,
  res: Response
) {
  try {
    // 1. Ensure the authenticated user exists.
    if (!req.auth) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    // 2. Validate the request body.
    const validation = createAssessmentSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid assessment data",
        errors: validation.error.issues
      });
    }

    // 3. Create the assessment.
    const assessment = await createAssessment(
      validation.data,
      req.auth.userId
    );

    return res.status(201).json({
      success: true,
      message: "Assessment created successfully",
      assessment
    });

  } catch (error) {
    // Selected problem IDs do not all exist.
    if (
      error instanceof Error &&
      error.message === "ONE_OR_MORE_PROBLEMS_NOT_FOUND"
    ) {
      return res.status(404).json({
        success: false,
        message: "One or more selected problems were not found"
      });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2003") {
        return res.status(400).json({
          success: false,
          message: "Invalid assessment creator"
        });
      }
    }

    console.error("Create assessment error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function publishAssessmentController(
  req: Request,
  res: Response
) {
  const validation = assessmentIdSchema.safeParse(req.params.id);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID"
    });
  }

  try {
    const assessment = await publishAssessment(validation.data);

    return res.status(200).json({
      success: true,
      message: "Assessment published successfully",
      assessment
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ASSESSMENT_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Assessment not found"
        });
      }

      if (error.message === "ASSESSMENT_NOT_DRAFT") {
        return res.status(400).json({
          success: false,
          message: "Only draft assessments can be published"
        });
      }
    }

    console.error("Publish assessment error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function startAssessmentController(
  req: Request,
  res: Response
) {
  const validation = assessmentIdSchema.safeParse(req.params.id);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID"
    });
  }

  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  try {
    const participation = await startAssessment(
      validation.data,
      req.auth.userId
    );

    return res.status(200).json({
      success: true,
      message: "Assessment started successfully",
      participation
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "PARTICIPANT_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "You must join this assessment before starting it"
        });
      }

      if (error.message === "ASSESSMENT_NOT_AVAILABLE") {
        return res.status(409).json({
          success: false,
          message: "Assessment is not available"
        });
      }

      if (error.message === "ASSESSMENT_NOT_STARTED") {
        return res.status(409).json({
          success: false,
          message: "Assessment has not started yet"
        });
      }

      if (error.message === "ASSESSMENT_ENDED") {
        return res.status(409).json({
          success: false,
          message: "Assessment has ended"
        });
      }

      if (error.message === "PARTICIPANT_SUBMITTED") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation has already been submitted"
        });
      }

      if (error.message === "PARTICIPANT_TIMED_OUT") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation has timed out"
        });
      }

      if (error.message === "PARTICIPANT_CANNOT_START") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation cannot be started"
        });
      }
    }

    console.error("Start assessment error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function joinAssessmentController(
  req: Request,
  res: Response
) {
  const validation = assessmentIdSchema.safeParse(req.params.id);
  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID"
    });
  }

  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  try {
    const result = await joinAssessment(validation.data, req.auth.userId);
    return res.status(result.created ? 201 : 200).json({
      success: true,
      message: result.created
        ? "Assessment joined successfully"
        : "You have already joined this assessment",
      participation: result.participation
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "ASSESSMENT_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Assessment not found"
        });
      }

      if (
        error.message === "ASSESSMENT_NOT_AVAILABLE" ||
        error.message === "ASSESSMENT_ALREADY_ENDED"
      ) {
        return res.status(409).json({
          success: false,
          message: error.message === "ASSESSMENT_ALREADY_ENDED"
            ? "Assessment has ended"
            : "Assessment is not available"
        });
      }
    }

    console.error("Join assessment error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function getMyAssessmentsController(
  req: Request,
  res: Response
) {
  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  const validation = assessmentPaginationSchema.safeParse(req.query);
  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid pagination parameters",
      errors: validation.error.issues
    });
  }

  try {
    const result = await getMyAssessments(
      req.auth.userId,
      validation.data.page,
      validation.data.limit
    );
    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error("Get my assessments error:", error);
    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function submitAssessmentController(
  req: Request,
  res: Response
) {
  const validation = assessmentIdSchema.safeParse(req.params.id);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid assessment ID"
    });
  }

  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  try {
    const participation = await submitAssessment(
      validation.data,
      req.auth.userId
    );

    return res.status(200).json({
      success: true,
      message: "Assessment submitted successfully",
      participation
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "PARTICIPANT_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "You must join this assessment before submitting it"
        });
      }

      if (error.message === "PARTICIPANT_ALREADY_SUBMITTED") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation has already been submitted"
        });
      }

      if (error.message === "PARTICIPANT_TIMED_OUT") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation has timed out"
        });
      }

      if (error.message === "PARTICIPANT_NOT_STARTED") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation has not been started"
        });
      }

      if (error.message === "PARTICIPANT_CANNOT_SUBMIT") {
        return res.status(409).json({
          success: false,
          message: "Assessment participation cannot be submitted"
        });
      }
    }

    console.error("Submit assessment error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function getPublishedAssessmentsController(
  req: Request,
  res: Response
) {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 50
    ) {
      return res.status(400).json({
        success: false,
        message: "Invalid pagination parameters"
      });
    }

    const result = await getPublishedAssessments(page, limit);

    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    console.error("Get published assessments error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}