import "dotenv/config";
import express from "express";
import cors from "cors";
import healthRoutes from "./routes/healthroutes.js";
import { pgPool, prisma } from "./config/prisma.js";
import { apiRedis, redis } from "./config/redis.js";
import { isOriginAllowed, parseAllowedOrigins } from "./config/cors.js";
import { securityHeaders } from "./middleware/securitymiddleware.js";
import { createRateLimiter } from "./middleware/ratelimitmiddleware.js";
import { errorHandler, notFoundHandler } from "./middleware/errormiddleware.js";
import authRoutes from "./routes/authroutes.js";
import problemRoutes from "./routes/problemroutes.js";
import assessmentRoutes from "./routes/assessmentroutes.js";
import submissionRoutes from "./routes/submissionroutes.js";
import customRunRoutes from "./routes/customrunroutes.js";
import topicRoutes from "./routes/topicroutes.js";
import analyticsRoutes from "./routes/analyticsroutes.js";

export function createApp() {
  const app = express();
  const allowedOrigins = parseAllowedOrigins(process.env.CORS_ORIGIN);

  if (process.env.TRUST_PROXY === "true") {
    app.set("trust proxy", 1);
  }

  app.disable("x-powered-by");
  app.use(securityHeaders);
  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin, allowedOrigins)) {
          return callback(null, true);
        }
        return callback(new Error("CORS_NOT_ALLOWED"));
      },
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization"]
    })
  );
  app.use(express.json({ limit: "256kb" }));

  const globalMax = Number(process.env.GLOBAL_RATE_LIMIT_MAX ?? 1000);
  const generalApiLimiter = createRateLimiter({
    namespace: "api",
    windowMs: 60_000,
    max: Number.isInteger(globalMax) && globalMax > 0 ? globalMax : 1000
  });

  app.use("/api/health", healthRoutes);
  app.use("/api", generalApiLimiter);
  app.use("/api/auth", authRoutes);
  app.use("/api/problems", problemRoutes);
  app.use("/api/assessments", assessmentRoutes);
  app.use("/api/submissions", submissionRoutes);
  app.use("/api/runs", customRunRoutes);
  app.use("/api/topics", topicRoutes);
  app.use("/api/analytics", analyticsRoutes);

  app.use("/api", notFoundHandler);
  app.use(errorHandler);

  return app;
}

const PORT = Number(process.env.PORT ?? 5000);

async function startServer() {
  try {
    await prisma.$connect();
    console.log("Connected to database");

    // Optional single-service mode for free-tier hosts (e.g. Render Free Web Service).
    if (process.env.RUN_WORKER_IN_API === "true") {
      await import("./worker.js");
      console.log("Embedded BullMQ workers started inside API process");
    }

    const app = createApp();
    const server = app.listen(PORT, () => {
      console.log(`CloudJudge API running on port ${PORT}`);
    });

    let shuttingDown = false;
    const shutdown = async () => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log("Shutting down CloudJudge API...");

      server.close(async () => {
        try {
          await prisma.$disconnect();
          await pgPool.end();
          await apiRedis.quit().catch(() => apiRedis.disconnect());
          await redis.quit().catch(() => redis.disconnect());
          console.log("CloudJudge API shut down cleanly");
          process.exit(0);
        } catch (error) {
          console.error("Error during API shutdown:", error);
          process.exit(1);
        }
      });

      setTimeout(() => {
        console.error("Forced shutdown after timeout");
        process.exit(1);
      }, 10_000).unref();
    };

    process.on("SIGINT", () => void shutdown());
    process.on("SIGTERM", () => void shutdown());
  } catch (error) {
    console.error("Failed to start server", error);
    process.exit(1);
  }
}

startServer();
