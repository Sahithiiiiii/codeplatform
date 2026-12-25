import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import Redis from "ioredis";

import { isOriginAllowed, parseAllowedOrigins } from "../src/config/cors.js";
import { buildRedisOptions } from "../src/config/redis.js";

const probe = new Redis({
  host: "localhost",
  port: 6379,
  lazyConnect: true,
  connectTimeout: 500,
  maxRetriesPerRequest: 1,
  retryStrategy: () => null
});
probe.on("error", () => {});

let redisAvailable = false;
try {
  await probe.connect();
  await probe.ping();
  redisAvailable = true;
} catch {
  redisAvailable = false;
} finally {
  probe.disconnect();
}

const rateLimitModule = redisAvailable
  ? await import("../src/middleware/ratelimitmiddleware.js")
  : null;
const redisClient = redisAvailable
  ? (await import("../src/config/redis.js")).redis
  : null;

after(async () => {
  if (redisClient) {
    await redisClient.quit();
  }
});

test("CORS allowlist parses comma-separated origins and normalizes trailing slashes", () => {
  const allowed = parseAllowedOrigins("https://app.cloudjudge.dev/, http://localhost:5173 ");
  assert.deepEqual(allowed, ["https://app.cloudjudge.dev", "http://localhost:5173"]);
  assert.equal(isOriginAllowed("https://app.cloudjudge.dev", allowed), true);
  assert.equal(isOriginAllowed("https://app.cloudjudge.dev/", allowed), true);
  assert.equal(isOriginAllowed("https://evil.example.com", allowed), false);
  assert.equal(isOriginAllowed(undefined, allowed), true);
});

test("Redis config supports REDIS_URL with TLS and fallback host/port", () => {
  const tlsConfig = buildRedisOptions({
    REDIS_URL: "rediss://default:token@example.upstash.io:6379"
  });
  assert.equal(tlsConfig.url, "rediss://default:token@example.upstash.io:6379");
  assert.ok(tlsConfig.options.tls);
  assert.equal(tlsConfig.options.maxRetriesPerRequest, null);

  const localConfig = buildRedisOptions({
    REDIS_HOST: "127.0.0.1",
    REDIS_PORT: "6380"
  });
  assert.equal(localConfig.url, undefined);
  assert.equal(localConfig.options.host, "127.0.0.1");
  assert.equal(localConfig.options.port, 6380);
  assert.equal(localConfig.options.maxRetriesPerRequest, null);
});

test("Redis rate limiter enforces window limit and isolates keys", {
  skip: !redisAvailable
}, async () => {
  assert.ok(rateLimitModule);
  assert.ok(redisClient);

  const keyA = `ratelimit:test:${randomUUID()}`;
  const keyB = `ratelimit:test:${randomUUID()}`;

  try {
    const r1 = await rateLimitModule.consumeRateLimit(keyA, 5000, 2);
    const r2 = await rateLimitModule.consumeRateLimit(keyA, 5000, 2);
    const r3 = await rateLimitModule.consumeRateLimit(keyA, 5000, 2);
    const other = await rateLimitModule.consumeRateLimit(keyB, 5000, 2);

    assert.equal(r1.allowed, true);
    assert.equal(r1.remaining, 1);
    assert.equal(r2.allowed, true);
    assert.equal(r2.remaining, 0);
    assert.equal(r3.allowed, false);
    assert.equal(r3.remaining, 0);
    assert.ok(r3.retryAfterSeconds >= 1);
    assert.equal(other.allowed, true);
  } finally {
    await redisClient.del(keyA, keyB);
  }
});
