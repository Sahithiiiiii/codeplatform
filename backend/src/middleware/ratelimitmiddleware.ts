import type { Request, Response, NextFunction } from "express";
import { apiRedis } from "../config/redis.js";

const RATE_LIMIT_SCRIPT = `
local current = redis.call("INCR", KEYS[1])
if current == 1 then
  redis.call("PEXPIRE", KEYS[1], tonumber(ARGV[1]))
end
local ttl = redis.call("PTTL", KEYS[1])
return { current, ttl }
`;

export interface RateLimitOptions {
  namespace: string;
  windowMs: number;
  max: number;
  keyGenerator?: (req: Request) => string;
  message?: string;
}

export async function consumeRateLimit(
  key: string,
  windowMs: number,
  max: number
): Promise<{
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}> {
  const result = (await apiRedis.eval(
    RATE_LIMIT_SCRIPT,
    1,
    key,
    String(windowMs)
  )) as [number, number];

  const count = Number(result[0] ?? 1);
  const ttlMs = Math.max(Number(result[1] ?? windowMs), 0);
  const remaining = Math.max(max - count, 0);
  const retryAfterSeconds = Math.max(Math.ceil(ttlMs / 1000), 1);

  return {
    allowed: count <= max,
    remaining,
    retryAfterSeconds
  };
}

function defaultKeyGenerator(req: Request): string {
  if (req.auth?.userId) {
    return `user:${req.auth.userId}`;
  }
  return `ip:${req.ip || req.socket.remoteAddress || "unknown"}`;
}

export function createRateLimiter(options: RateLimitOptions) {
  const enabled = process.env.RATE_LIMIT_ENABLED !== "false";

  return async (req: Request, res: Response, next: NextFunction) => {
    if (!enabled) {
      return next();
    }

    const identity = (options.keyGenerator ?? defaultKeyGenerator)(req);
    const key = `ratelimit:${options.namespace}:${identity}`;

    try {
      const result = await consumeRateLimit(key, options.windowMs, options.max);
      res.setHeader("X-RateLimit-Limit", String(options.max));
      res.setHeader("X-RateLimit-Remaining", String(result.remaining));

      if (!result.allowed) {
        res.setHeader("Retry-After", String(result.retryAfterSeconds));
        return res.status(429).json({
          success: false,
          message: options.message ?? "Too many requests. Please slow down and try again."
        });
      }

      return next();
    } catch (error) {
      console.error(`Rate limiter error (${options.namespace}):`, error);
      // Fail open so transient Redis hiccups do not lock out legitimate traffic.
      return next();
    }
  };
}
