
import type {
  ExecutionResult
} from "./executiontypes.js";

export interface ExpectedTestCase {
  testCaseId: string;
  expectedOutput: string;
}

export interface EvaluationResult {
  verdict:
    | "ACCEPTED"
    | "WRONG_ANSWER"
    | "TIME_LIMIT_EXCEEDED"
    | "RUNTIME_ERROR"
    | "COMPILATION_ERROR"
    | "INTERNAL_ERROR";

  executionTimeMs: number;
  memoryUsedMb: number | null;
  stdout: string;
  stderr: string;
  errorMessage: string | null;
}

function normalizeOutput(output: string): string {
  return output.replace(/\r\n/g, "\n").trim();
}

export function evaluateExecution(
  result: ExecutionResult,
  expectedTestCases: ExpectedTestCase[]
): EvaluationResult {
  const totalExecutionTime = result.testCaseResults.reduce(
    (total, testCase) => total + testCase.executionTimeMs,
    0
  );

  const outputs = result.testCaseResults
    .map((testCase) => testCase.stdout)
    .join("\n");

  const errors = result.testCaseResults
    .map((testCase) => testCase.stderr)
    .filter(Boolean)
    .join("\n");

  const baseResult = {
    executionTimeMs: totalExecutionTime,
    memoryUsedMb: null,
    stdout: outputs,
    stderr: errors
  };

  if (result.compilationTimedOut) {
    return {
      ...baseResult,
      verdict: "TIME_LIMIT_EXCEEDED",
      errorMessage: "Compilation time limit exceeded"
    };
  }

  if (result.compilationError !== null) {
    return {
      ...baseResult,
      verdict: "COMPILATION_ERROR",
      stderr: result.compilationError,
      errorMessage: result.compilationError
    };
  }

  if (result.outputLimitExceeded) {
    return {
      ...baseResult,
      verdict: "RUNTIME_ERROR",
      errorMessage: "Output limit exceeded"
    };
  }

  if (expectedTestCases.length === 0) {
    return {
      ...baseResult,
      verdict: "INTERNAL_ERROR",
      errorMessage: "No test cases configured for this problem"
    };
  }

  if (
    result.testCaseResults.length !== expectedTestCases.length
  ) {
    return {
      ...baseResult,
      verdict: "INTERNAL_ERROR",
      errorMessage: "Execution result count does not match test case count"
    };
  }

  const expectedOutputMap = new Map(
    expectedTestCases.map((testCase) => [
      testCase.testCaseId,
      testCase.expectedOutput
    ])
  );

  for (const actual of result.testCaseResults) {
    const expected = expectedOutputMap.get(actual.testCaseId);

    if (expected === undefined) {
      return {
        ...baseResult,
        verdict: "INTERNAL_ERROR",
        errorMessage: "Unexpected test case result"
      };
    }

    if (actual.timedOut) {
      return {
        ...baseResult,
        verdict: "TIME_LIMIT_EXCEEDED",
        errorMessage: "Execution time limit exceeded"
      };
    }

    if (actual.outputLimitExceeded) {
      return {
        ...baseResult,
        verdict: "RUNTIME_ERROR",
        errorMessage: "Output limit exceeded"
      };
    }

    if (actual.exitCode !== 0) {
      return {
        ...baseResult,
        verdict: "RUNTIME_ERROR",
        errorMessage: actual.stderr || "Program exited with an error"
      };
    }

    if (
      normalizeOutput(actual.stdout) !==
      normalizeOutput(expected)
    ) {
      return {
        ...baseResult,
        verdict: "WRONG_ANSWER",
        errorMessage: null
      };
    }
  }

  return {
    ...baseResult,
    verdict: "ACCEPTED",
    errorMessage: null
  };
}
