import assert from "node:assert/strict";
import test from "node:test";

import { evaluateExecution } from "../src/execution/evaluator.js";
import { createSubmissionSchema } from "../src/validators/submissionvalidator.js";

test("evaluator returns INTERNAL_ERROR when problem has no test cases", () => {
  const evaluation = evaluateExecution({
    compilationError: null,
    compilationTimedOut: false,
    outputLimitExceeded: false,
    testCaseResults: []
  }, []);

  assert.equal(evaluation.verdict, "INTERNAL_ERROR");
  assert.equal(evaluation.errorMessage, "No test cases configured for this problem");
});

test("submission validator preserves leading indentation and rejects blank code", () => {
  const valid = createSubmissionSchema.safeParse({
    problemId: "11111111-1111-4111-8111-111111111111",
    language: "PYTHON",
    sourceCode: "  print('hello')\n"
  });

  assert.equal(valid.success, true);
  if (valid.success) {
    assert.equal(valid.data.sourceCode, "  print('hello')\n");
  }

  const blank = createSubmissionSchema.safeParse({
    problemId: "11111111-1111-4111-8111-111111111111",
    language: "PYTHON",
    sourceCode: "   \n\t  "
  });

  assert.equal(blank.success, false);
});

test("submission validator enforces UTF-8 byte limit", () => {
  const oversized = createSubmissionSchema.safeParse({
    problemId: "11111111-1111-4111-8111-111111111111",
    language: "PYTHON",
    sourceCode: "€".repeat(17_000) // 51,000 UTF-8 bytes
  });

  assert.equal(oversized.success, false);
});
