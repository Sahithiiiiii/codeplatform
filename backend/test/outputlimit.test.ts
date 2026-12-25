import assert from "node:assert/strict";
import test from "node:test";

import {
  appendDockerOutput,
  createDockerOutputCapture,
  getDockerOutput,
  MAX_OUTPUT_BYTES
} from "../src/execution/dockerrunner.js";
import { evaluateExecution } from "../src/execution/evaluator.js";

test("combined output limit is explicit and preserves captured output", () => {
  const capture = createDockerOutputCapture();

  assert.equal(
    appendDockerOutput(
      capture,
      "stdout",
      Buffer.alloc(MAX_OUTPUT_BYTES, "a")
    ),
    false
  );
  assert.equal(
    appendDockerOutput(capture, "stderr", Buffer.from("b")),
    true
  );

  const output = getDockerOutput(capture);
  assert.equal(output.outputLimitExceeded, true);
  assert.equal(output.stdout.length, MAX_OUTPUT_BYTES);
  assert.equal(output.stderr, "\nOutput limit exceeded");
});

test("assessment evaluation does not accept output-limit termination", () => {
  const evaluation = evaluateExecution({
    compilationError: null,
    compilationTimedOut: false,
    outputLimitExceeded: true,
    testCaseResults: [{
      testCaseId: "case",
      stdout: "expected",
      stderr: "\nOutput limit exceeded",
      exitCode: 0,
      executionTimeMs: 5,
      memoryUsedMb: null,
      timedOut: false,
      outputLimitExceeded: true
    }]
  }, [{
    testCaseId: "case",
    expectedOutput: "expected"
  }]);

  assert.equal(evaluation.verdict, "RUNTIME_ERROR");
  assert.equal(evaluation.errorMessage, "Output limit exceeded");
});
