
import type { Request, Response } from "express";
import { Prisma } from "../generated/prisma/client.js";
import {
    createProblemSchema,
    problemListQuerySchema,
    updateProblemSchema
} from "../validators/problemvalidator.js";

import {
    createProblem,
    getAdminProblemById,
    getAllProblems,
    getProblemById,
    ProblemTestCaseUpdateError,
    updateProblem
} from "../services/problemservice.js";
export async function createProblemController(
    req: Request,
    res: Response
) {
    try {
        const validation = createProblemSchema.safeParse(req.body);

        if (!validation.success) {
            return res.status(400).json({
                success: false,
                message: "Invalid problem data",
                errors: validation.error.issues
            });
        }

        if (!req.auth) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        const problem = await createProblem(
            validation.data,
            req.auth.userId
        );

        return res.status(201).json({
            success: true,
            message: "Problem created successfully",
            problem
        });

    } catch (error) {
        if (
            error instanceof Prisma.PrismaClientKnownRequestError &&
            error.code === "P2002"
        ) {
            return res.status(409).json({
                success: false,
                message: "A problem with this slug already exists"
            });
        }

        console.error("Create problem error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}

export async function getProblemsController(
    req: Request,
    res: Response
) {
    const validation = problemListQuerySchema.safeParse(req.query);
    if (!validation.success) {
        return res.status(400).json({
            success: false,
            message: "Invalid problem query parameters",
            errors: validation.error.issues
        });
    }

    try {
        const { problems, pagination } = await getAllProblems(
            validation.data,
            req.auth ? { userId: req.auth.userId, role: req.auth.role } : undefined
        );

        return res.status(200).json({
            success: true,
            count: problems.length,
            problems,
            pagination
        });
    } catch (error) {
        console.error("Get problems error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}

export async function getProblemByIdController(
    req: Request,
    res: Response
) {
    try {
        const id = req.params.id;

        if (
            typeof id !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid problem ID"
            });
        }

        const problem = await getProblemById(
            id,
            req.auth ? { userId: req.auth.userId, role: req.auth.role } : undefined
        );

        if (!problem) {
            return res.status(404).json({
                success: false,
                message: "Problem not found"
            });
        }

        return res.status(200).json({
            success: true,
            problem
        });
    } catch (error) {
        console.error("Get problem error:", error);

        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}

export async function getAdminProblemByIdController(
    req: Request,
    res: Response
) {
    try {
        const id = req.params.id;

        if (
            typeof id !== "string" ||
            !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid problem ID"
            });
        }

        const problem = await getAdminProblemById(id);
        if (!problem) {
            return res.status(404).json({
                success: false,
                message: "Problem not found"
            });
        }

        return res.status(200).json({
            success: true,
            problem
        });
    } catch (error) {
        console.error("Get admin problem error:", error);
        return res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
}

export async function updateProblemController(
  req: Request,
  res: Response
) {
  try {
    const id = req.params.id;

    if (typeof id !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
      return res.status(400).json({
        success: false,
        message: "Invalid problem ID"
      });
    }

    const validation = updateProblemSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid problem data",
        errors: validation.error.issues
      });
    }

    const problem = await updateProblem(id, validation.data);

    return res.status(200).json({
      success: true,
      message: "Problem updated successfully",
      problem
    });

  } catch (error) {
    if (error instanceof ProblemTestCaseUpdateError) {
      return res.status(400).json({
        success: false,
        message: error.message
      });
    }

    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2025") {
        return res.status(404).json({
          success: false,
          message: "Problem not found"
        });
      }

      if (error.code === "P2002") {
        return res.status(409).json({
          success: false,
          message: "A problem with this slug already exists"
        });
      }
    }

    console.error("Update problem error:", error);

    return res.status(500).json({
      success: false,
      message: "Internal server error"
    });
  }
}
