import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test, { after } from "node:test";
import Redis from "ioredis";

import type { CustomRunRecord } from "../src/execution/customruntypes.js";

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

const stateStore = redisAvailable
  ? await import("../src/execution/customrunstore.js")
  : null;
const redisClient = redisAvailable
  ? (await import("../src/config/redis.js")).redis
  : null;

after(async () => {
  if (redisClient) {
    await redisClient.quit();
  }
});

function createRun(): CustomRunRecord {
  return {
    id: randomUUID(),
    userId: randomUUID(),
    language: "PYTHON",
    sourceCode: "print(input())",
    stdin: "hello",
    status: "QUEUED",
    createdAt: new Date().toISOString(),
    result: null,
    errorMessage: null
  };
}

test("atomic claims allow only one duplicate attempt to claim QUEUED", {
  skip: !redisAvailable
}, async () => {
  assert.ok(stateStore);
  const run = createRun();

  try {
    await stateStore.createCustomRunRecord(run);
    const claims = await Promise.all([
      stateStore.transitionCustomRun(
        run.id,
        "QUEUED",
        "RUNNING",
        null,
        null
      ),
      stateStore.transitionCustomRun(
        run.id,
        "QUEUED",
        "RUNNING",
        null,
        null
      )
    ]);

    assert.equal(claims.filter(Boolean).length, 1);
    const storedRun = await stateStore.getCustomRun(run.id);
    assert.equal(storedRun?.status, "RUNNING");
    assert.equal(storedRun?.userId, run.userId);
    assert.equal(storedRun?.sourceCode, run.sourceCode);
    assert.equal(storedRun?.stdin, run.stdin);
  } finally {
    await stateStore.deleteCustomRun(run.id);
  }
});

test("late duplicate transitions cannot overwrite a terminal result", {
  skip: !redisAvailable
}, async () => {
  assert.ok(stateStore);
  const run = createRun();
  const result = {
    stdout: "hello\n",
    stderr: "",
    exitCode: 0,
    executionTimeMs: 12,
    timedOut: false,
    outputLimitExceeded: false,
    compilationError: null,
    compilationTimedOut: false
  };

  try {
    await stateStore.createCustomRunRecord(run);
    assert.ok(await stateStore.transitionCustomRun(
      run.id,
      "QUEUED",
      "RUNNING",
      null,
      null
    ));
    assert.ok(await stateStore.transitionCustomRun(
      run.id,
      "RUNNING",
      "COMPLETED",
      result,
      null
    ));

    const staleFailure = await stateStore.transitionCustomRun(
      run.id,
      "RUNNING",
      "FAILED",
      null,
      "Execution processing failed"
    );

    assert.equal(staleFailure, null);
    const completedRun = await stateStore.getCustomRun(run.id);
    assert.equal(completedRun?.status, "COMPLETED");
    assert.deepEqual(completedRun?.result, result);
    assert.equal(completedRun?.sourceCode, "");
    assert.equal(completedRun?.stdin, "");
  } finally {
    await stateStore.deleteCustomRun(run.id);
  }
});

test("exhausted queued jobs can be marked failed through valid transitions", {
  skip: !redisAvailable
}, async () => {
  assert.ok(stateStore);
  const run = createRun();

  try {
    await stateStore.createCustomRunRecord(run);
    assert.equal(
      await stateStore.markCustomRunFailed(
        run.id,
        "Execution processing failed"
      ),
      true
    );

    const failedRun = await stateStore.getCustomRun(run.id);
    assert.equal(failedRun?.status, "FAILED");
    assert.equal(failedRun?.errorMessage, "Execution processing failed");
    assert.equal(failedRun?.sourceCode, "");
    assert.equal(failedRun?.stdin, "");
    assert.equal(
      await stateStore.markCustomRunFailed(
        run.id,
        "Late failure must not overwrite"
      ),
      false
    );
    assert.equal(
      (await stateStore.getCustomRun(run.id))?.errorMessage,
      "Execution processing failed"
    );
  } finally {
    await stateStore.deleteCustomRun(run.id);
  }
});

test("missing and expired run records are not returned", {
  skip: !redisAvailable
}, async () => {
  assert.ok(stateStore);
  assert.ok(redisClient);
  const missingId = randomUUID();
  const run = createRun();

  assert.equal(await stateStore.getCustomRun(missingId), null);

  try {
    await stateStore.createCustomRunRecord(run);
    await redisClient.pexpire(`custom-run:${run.id}`, 1);
    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(await stateStore.getCustomRun(run.id), null);
  } finally {
    await stateStore.deleteCustomRun(run.id);
  }
});
