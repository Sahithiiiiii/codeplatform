import type { Request, Response, NextFunction } from "express";

export function notFoundHandler(_req: Request, res: Response) {
  res.status(404).json({
    success: false,
    message: "Route not found"
  });
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (res.headersSent) {
    return next(error);
  }

  if (error instanceof SyntaxError && "status" in error && error.status === 400) {
    return res.status(400).json({
      success: false,
      message: "Invalid JSON payload"
    });
  }

  if (error instanceof Error && "type" in error && error.type === "entity.too.large") {
    return res.status(413).json({
      success: false,
      message: "Request payload is too large"
    });
  }

  if (error instanceof Error && error.message === "CORS_NOT_ALLOWED") {
    return res.status(403).json({
      success: false,
      message: "Origin is not allowed by CORS policy"
    });
  }

  console.error("Unhandled API error:", error);

  return res.status(500).json({
    success: false,
    message: "Internal server error"
  });
}
