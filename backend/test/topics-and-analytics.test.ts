import assert from "node:assert/strict";
import test from "node:test";

import {
  classifyTopicProficiency,
  MIN_ATTEMPTS_FOR_CLASSIFICATION
} from "../src/services/analyticsservice.js";
import { createProblemSchema, updateProblemSchema } from "../src/validators/problemvalidator.js";

test("classifyTopicProficiency requires minimum sample threshold before marking weak", () => {
  assert.equal(MIN_ATTEMPTS_FOR_CLASSIFICATION, 3);
  assert.equal(classifyTopicProficiency(0, 0, 0), "INSUFFICIENT_DATA");
  assert.equal(classifyTopicProficiency(1, 0, 0), "INSUFFICIENT_DATA");
  assert.equal(classifyTopicProficiency(2, 0, 0), "INSUFFICIENT_DATA");
});

test("classifyTopicProficiency classifies WEAK, DEVELOPING, and STRONG accurately", () => {
  // 3 attempts, 0 solved -> WEAK
  assert.equal(classifyTopicProficiency(3, 0, 0), "WEAK");
  // 5 attempts, 2 accepted (40% < 45%) -> WEAK
  assert.equal(classifyTopicProficiency(5, 2, 1), "WEAK");
  // 4 attempts, 2 accepted (50%), 1 solved -> DEVELOPING
  assert.equal(classifyTopicProficiency(4, 2, 1), "DEVELOPING");
  // 4 attempts, 3 accepted (75%), only 1 unique solved -> DEVELOPING
  assert.equal(classifyTopicProficiency(4, 3, 1), "DEVELOPING");
  // 4 attempts, 3 accepted (75%), 2 unique solved -> STRONG
  assert.equal(classifyTopicProficiency(4, 3, 2), "STRONG");
});

test("problem validator accepts optional M6 metadata and topicIds", () => {
  const created = createProblemSchema.safeParse({
    title: "Two Sum",
    slug: "two-sum",
    description: "Find two indices whose values sum to target.",
    inputFormat: "First line n, second line n integers, third line target.",
    outputFormat: "Two 0-based indices separated by a space.",
    constraints: "2 <= n <= 10^5",
    starterCode: { PYTHON: "def solve():\n    pass\n" },
    topicIds: ["11111111-1111-4111-8111-111111111111"],
    difficulty: "EASY",
    testCases: [{ input: "2\n2 7\n9", expectedOutput: "0 1", isHidden: false, position: 1 }]
  });
  assert.equal(created.success, true);

  const updated = updateProblemSchema.safeParse({
    topicIds: ["11111111-1111-4111-8111-111111111111"]
  });
  assert.equal(updated.success, true);
});
