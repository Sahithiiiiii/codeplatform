import type { SupportedLanguage } from "./executiontypes.js";

export type CustomRunStatus =
  | "QUEUED"
  | "RUNNING"
  | "COMPLETED"
  | "FAILED";

export interface CustomRunResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  executionTimeMs: number | null;
  timedOut: boolean;
  outputLimitExceeded: boolean;
  compilationError: string | null;
  compilationTimedOut: boolean;
}

export interface CustomRunRecord {
  id: string;
  userId: string;
  language: SupportedLanguage;
  sourceCode: string;
  stdin: string;
  status: CustomRunStatus;
  createdAt: string;
  result: CustomRunResult | null;
  errorMessage: string | null;
}

export interface CustomRunJobData {
  runId: string;
}
