export type SupportedLanguage = "PYTHON" | "JAVA" | "CPP";

export interface ExecutionTestCase {
  testCaseId: string;
  input: string;
}

export interface ExecutionInput {
  sourceCode: string;
  testCases: ExecutionTestCase[];
  timeLimitMs: number;
  memoryLimitMb: number;
}

export interface TestCaseExecutionResult {
  testCaseId: string;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  executionTimeMs: number;
  memoryUsedMb: number | null;
  timedOut: boolean;
  outputLimitExceeded: boolean;
}

export interface ExecutionResult {
  compilationError: string | null;
  compilationTimedOut: boolean;
  outputLimitExceeded: boolean;
  testCaseResults: TestCaseExecutionResult[];
}