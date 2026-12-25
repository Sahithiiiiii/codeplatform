import type { Request, Response } from "express";
import { prisma } from "../config/prisma.js";
import { apiRedis } from "../config/redis.js";

export const getHealth = (_req: Request, res: Response) => {
  res.status(200).json({
    success: true,
    message: "CloudJudge API is running",
    timestamp: new Date().toISOString()
  });
};

export const getReadiness = async (_req: Request, res: Response) => {
  let database: "ok" | "error" = "error";
  let cache: "ok" | "error" = "error";

  try {
    await prisma.$queryRaw`SELECT 1`;
    database = "ok";
  } catch (error) {
    console.error("Readiness database check failed:", error);
  }

  try {
    const pong = await apiRedis.ping();
    if (pong === "PONG") {
      cache = "ok";
    }
  } catch (error) {
    console.error("Readiness redis check failed:", error);
  }

  const ready = database === "ok" && cache === "ok";

  res.status(ready ? 200 : 503).json({
    success: ready,
    checks: {
      database,
      redis: cache
    },
    timestamp: new Date().toISOString()
  });
};
