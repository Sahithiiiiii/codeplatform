
import {
  mkdtemp,
  writeFile,
  rm
} from "node:fs/promises";

import { tmpdir } from "node:os";
import { join } from "node:path";

import type { CodeExecutor } from "./codeexecutor.js";

import type {
  ExecutionInput,
  ExecutionResult
} from "./executiontypes.js";

import { runInDocker } from "./dockerrunner.js";

export class PythonExecutor implements CodeExecutor {
  async execute(input: ExecutionInput): Promise<ExecutionResult> {
    const testCaseResults: ExecutionResult["testCaseResults"] = [];

    for (const testCase of input.testCases) {
      const workspace = await mkdtemp(
        join(tmpdir(), "cloudjudge-python-")
      );

      try {
        await writeFile(
          join(workspace, "main.py"),
          input.sourceCode,
          "utf-8"
        );

        const result = await runInDocker({
          image: "python:3.12-slim",
          command: ["python", "-I", "main.py"],
          stdin: testCase.input,
          workspace,
          timeLimitMs: input.timeLimitMs,
          memoryLimitMb: input.memoryLimitMb
        });

        testCaseResults.push({
          testCaseId: testCase.testCaseId,
          stdout: result.stdout,
          stderr: result.stderr,
          exitCode: result.exitCode,
          executionTimeMs: result.executionTimeMs,
          memoryUsedMb: null,
          timedOut: result.timedOut,
          outputLimitExceeded: result.outputLimitExceeded
        });
      } finally {
        await rm(workspace, {
          recursive: true,
          force: true
        });
      }
    }

    return {
      compilationError: null,
      compilationTimedOut: false,
      outputLimitExceeded: testCaseResults.some(
        (result) => result.outputLimitExceeded
      ),
      testCaseResults
    };
  }
}
