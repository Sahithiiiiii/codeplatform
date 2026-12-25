import assert from "node:assert/strict";
import test from "node:test";

import {
  checkQueueAdmission,
  evaluateQueueDepth,
  parseMaxQueueDepth
} from "../src/config/admission.js";
import { CACHE_KEYS } from "../src/config/cachekeys.js";

test("parseMaxQueueDepth falls back on invalid inputs", () => {
  assert.equal(parseMaxQueueDepth(undefined, 500), 500);
  assert.equal(parseMaxQueueDepth("0", 500), 500);
  assert.equal(parseMaxQueueDepth("-5", 500), 500);
  assert.equal(parseMaxQueueDepth("abc", 500), 500);
  assert.equal(parseMaxQueueDepth("250", 500), 250);
});

test("evaluateQueueDepth enforces queue capacity threshold", () => {
  const ok = evaluateQueueDepth(499, 500, 10);
  assert.equal(ok.allowed, true);
  assert.equal(ok.depth, 499);
  assert.equal(ok.retryAfterSec, 10);

  const full = evaluateQueueDepth(500, 500, 10);
  assert.equal(full.allowed, false);
  assert.equal(full.depth, 500);
});

test("checkQueueAdmission combines waiting and delayed jobs", async () => {
  const fakeQueue = {
    getWaitingCount: async () => 120,
    getDelayedCount: async () => 80
  };

  const result = await checkQueueAdmission(fakeQueue, 200, 5);
  assert.equal(result.allowed, false);
  assert.equal(result.depth, 200);
  assert.equal(result.retryAfterSec, 5);
});

test("cache keys are namespaced and stable", () => {
  assert.equal(CACHE_KEYS.publicProblem("abc"), "cj:cache:problem:public:abc");
  assert.equal(CACHE_KEYS.publishedAssessments, "cj:cache:assessments:published");
  assert.equal(CACHE_KEYS.topicsList, "cj:cache:topics:all");
});
