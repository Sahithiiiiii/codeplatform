import type { Request, Response } from "express";
import { z } from "zod";

import { createCustomRunSchema } from "../validators/customrunvalidator.js";
import {
  createCustomRun,
  getCustomRunForUser
} from "../services/customrunservice.js";
import { customRunQueue } from "../queues/customrunqueue.js";
import { checkQueueAdmission, parseMaxQueueDepth } from "../config/admission.js";

const customRunIdSchema = z.string().uuid();
const maxCustomRunQueueDepth = parseMaxQueueDepth(
  process.env.MAX_CUSTOM_RUN_QUEUE_DEPTH,
  200
);

export async function createCustomRunController(
  req: Request,
  res: Response
) {
  const validation = createCustomRunSchema.safeParse(req.body);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid custom run data",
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
        customRunQueue,
        maxCustomRunQueueDepth,
        5
      );
      if (!admission.allowed) {
        res.setHeader("Retry-After", String(admission.retryAfterSec));
        return res.status(429).json({
          success: false,
          message: "Custom-run queue is currently at capacity. Please retry shortly."
        });
      }
    } catch (queueError) {
      console.error("Custom-run queue admission check failed:", queueError);
      res.setHeader("Retry-After", "5");
      return res.status(503).json({
        success: false,
        message: "Custom-run execution queue is temporarily unavailable"
      });
    }

    const run = await createCustomRun(validation.data, req.auth.userId);

    return res.status(202).json({
      success: true,
      run: {
        id: run.id,
        status: run.status
      }
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "CUSTOM_RUN_QUEUE_UNAVAILABLE"
    ) {
      return res.status(503).json({
        success: false,
        message: "Custom-run execution queue is unavailable"
      });
    }

    console.error("Create custom run error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}

export async function getCustomRunController(
  req: Request,
  res: Response
) {
  const validation = customRunIdSchema.safeParse(req.params.id);

  if (!validation.success) {
    return res.status(400).json({
      success: false,
      message: "Invalid run ID"
    });
  }

  if (!req.auth) {
    return res.status(401).json({
      success: false,
      message: "Authentication required"
    });
  }

  try {
    const run = await getCustomRunForUser(
      validation.data,
      req.auth.userId
    );

    return res.status(200).json({
      success: true,
      run
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "CUSTOM_RUN_NOT_FOUND"
    ) {
      return res.status(404).json({
        success: false,
        message: "Run not found"
      });
    }

    console.error("Get custom run error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
