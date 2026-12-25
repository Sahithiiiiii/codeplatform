
import type { Request, Response } from "express";
import { z } from "zod";

import {
  createSubmissionSchema,
  submissionHistoryQuerySchema
} from "../validators/submissionvalidator.js";

import {
  createSubmission,
  getSubmissionHistory,
  getSubmissionStatus
} from "../services/submissionservice.js";
import { submissionQueue } from "../queues/submissionqueue.js";
import { checkQueueAdmission, parseMaxQueueDepth } from "../config/admission.js";

const submissionIdSchema = z.string().uuid();
const maxSubmissionQueueDepth = parseMaxQueueDepth(
  process.env.MAX_SUBMISSION_QUEUE_DEPTH,
  500
);

export async function createSubmissionController(
  req: Request,
  res: Response
) {
  const validation = createSubmissionSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid submission data",
      errors: validation.error.issues
    });
  }

  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  try {
    try {
      const admission = await checkQueueAdmission(
        submissionQueue,
        maxSubmissionQueueDepth,
        10
      );
      if (!admission.allowed) {
        res.setHeader("Retry-After", String(admission.retryAfterSec));
        return res.status(429).json({
          success: false,
          message: "Execution queue is currently at capacity. Please retry shortly."
        });
      }
    } catch (queueError) {
      console.error("Submission queue admission check failed:", queueError);
      res.setHeader("Retry-After", "10");
      return res.status(503).json({
        success: false,
        message: "Execution queue is temporarily unavailable"
      });
    }

    const submission = await createSubmission(
      validation.data,
      req.auth.userId
    );

    return res.status(201).json({
      success: true,
      message: "Submission created successfully",
      submission
    });
  } catch (error) {
    if (error instanceof Error) {
      const errors: Record<string, { status: number; message: string }> = {
        PROBLEM_NOT_FOUND: {
          status: 404,
          message: "Problem not found"
        },
        PARTICIPANT_NOT_FOUND: {
          status: 404,
          message: "Join the assessment before submitting"
        },
        PARTICIPATION_NOT_ACTIVE: {
          status: 409,
          message: "Your assessment participation is not active"
        },
        ASSESSMENT_NOT_AVAILABLE: {
          status: 409,
          message: "Assessment is not available"
        },
        ASSESSMENT_ENDED: {
          status: 409,
          message: "Assessment deadline has passed"
        },
        PROBLEM_NOT_IN_ASSESSMENT: {
          status: 400,
          message: "This problem does not belong to the assessment"
        },
        QUEUE_UNAVAILABLE: {
          status: 503,
          message: "Submission was saved, but execution queue is unavailable"
        }
      };

      const knownError = errors[error.message];

      if (knownError) {
        return res.status(knownError.status).json({
          success: false,
          message: knownError.message
        });
      }
    }

    console.error("Create submission error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function getSubmissionHistoryController(
  req: Request,
  res: Response
) {
  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  const validation = submissionHistoryQuerySchema.safeParse(req.query);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid submission history filters",
      errors: validation.error.issues
    });
  }

  try {
    const result = await getSubmissionHistory(
      validation.data,
      req.auth.userId,
      req.auth.role
    );

    return res.status(200).json({
      success: true,
      ...result
    });
  } catch (error) {
    if (error instanceof Error && error.message === "SUBMISSION_FORBIDDEN") {
      return res.status(403).json({
        success: false,
        message: "You don't have permission to access these submissions"
      });
    }

    console.error("Get submission history error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function getSubmissionStatusController(
  req: Request,
  res: Response
) {
  const validation = submissionIdSchema.safeParse(req.params.id);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid submission ID"
    });
  }

  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  try {
    const submission = await getSubmissionStatus(
      validation.data,
      req.auth.userId,
      req.auth.role
    );

    return res.status(200).json({
      success: true,
      submission
    });
  } catch (error) {
    if (error instanceof Error) {
      if (error.message === "SUBMISSION_NOT_FOUND") {
        return res.status(404).json({
          success: false,
          message: "Submission not found"
        });
      }

      if (error.message === "SUBMISSION_FORBIDDEN") {
        return res.status(403).json({
          success: false,
          message: "You don't have permission to access this submission"
        });
      }
    }

    console.error("Get submission status error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
