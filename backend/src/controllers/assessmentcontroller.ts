
import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import {
  assessmentIdSchema,
  createAssessmentSchema
} from "../validators/assessmentvalidator.js";
import {
  createAssessment,
  getPublishedAssessments,
  publishAssessment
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