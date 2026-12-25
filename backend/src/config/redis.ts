import "dotenv/config";
import { Redis, type RedisOptions } from "ioredis";

export function buildRedisOptions(env: NodeJS.ProcessEnv = process.env): {
  url?: string;
  options: RedisOptions;
} {
  const baseOptions: RedisOptions = {
    maxRetriesPerRequest: null,
    enableReadyCheck: true
  };

  if (env.REDIS_URL && env.REDIS_URL.trim().length > 0) {
    const url = env.REDIS_URL.trim();
    const useTls = url.startsWith("rediss://") || env.REDIS_TLS === "true";
    return {
      url,
      options: {
        ...baseOptions,
        ...(useTls ? { tls: {} } : {})
      }
    };
  }

  const host = env.REDIS_HOST?.trim() || "localhost";
  const parsedPort = Number(env.REDIS_PORT ?? 6379);
  const port = Number.isInteger(parsedPort) && parsedPort > 0 ? parsedPort : 6379;
  const password = env.REDIS_PASSWORD?.trim() || undefined;
  const useTls = env.REDIS_TLS === "true";

  return {
    options: {
      ...baseOptions,
      host,
      port,
      ...(password ? { password } : {}),
      ...(useTls ? { tls: {} } : {})
    }
  };
}

const config = buildRedisOptions();

export const redis = config.url
  ? new Redis(config.url, config.options)
  : new Redis(config.options);

redis.on("error", (error) => {
  console.error("Redis connection error:", error.message);
});
