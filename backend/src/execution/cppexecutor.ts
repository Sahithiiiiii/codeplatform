import {
  mkdtemp,
  rm,
  writeFile
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { CodeExecutor } from "./codeexecutor.js";
import type {
  ExecutionInput,
  ExecutionResult
} from "./executiontypes.js";
import { runInDocker } from "./dockerrunner.js";

const CPP_IMAGE = "gcc:14";
const COMPILATION_TIME_LIMIT_MS = 30_000;
const COMPILATION_MEMORY_LIMIT_MB = 512;

function getCompilationError(stdout: string, stderr: string): string {
  return [stdout, stderr].filter(Boolean).join("\n") || "Compilation failed";
}

export class CppExecutor implements CodeExecutor {
  async execute(input: ExecutionInput): Promise<ExecutionResult> {
    const compiledWorkspace = await mkdtemp(
      join(tmpdir(), "cloudjudge-cpp-")
    );

    try {
      await writeFile(
        join(compiledWorkspace, "main.cpp"),
        input.sourceCode,
        "utf-8"
      );

      const compilation = await runInDocker({
        image: CPP_IMAGE,
        command: [
          "g++",
          "-std=c++17",
          "-O2",
          "-pipe",
          "-o",
          "/workspace/main",
          "/workspace/main.cpp"
        ],
        stdin: "",
        workspace: compiledWorkspace,
        timeLimitMs: COMPILATION_TIME_LIMIT_MS,
        memoryLimitMb: COMPILATION_MEMORY_LIMIT_MB
      });

      if (compilation.timedOut) {
        return {
          compilationError: null,
          compilationTimedOut: true,
          outputLimitExceeded: compilation.outputLimitExceeded,
          testCaseResults: []
        };
      }

      if (compilation.exitCode !== 0) {
        return {
          compilationError: getCompilationError(
            compilation.stdout,
            compilation.stderr
          ),
          compilationTimedOut: false,
          outputLimitExceeded: compilation.outputLimitExceeded,
          testCaseResults: []
        };
      }

      const testCaseResults: ExecutionResult["testCaseResults"] = [];

      for (const testCase of input.testCases) {
        const testWorkspace = await mkdtemp(
          join(tmpdir(), "cloudjudge-cpp-test-")
        );

        try {
          const result = await runInDocker({
            image: CPP_IMAGE,
            command: ["/judge/main"],
            stdin: testCase.input,
            workspace: testWorkspace,
            readOnlyMounts: [
              {
                source: compiledWorkspace,
                target: "/judge"
              }
            ],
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
          await rm(testWorkspace, {
            recursive: true,
            force: true
          });
        }
      }

      return {
        compilationError: null,
        compilationTimedOut: false,
        outputLimitExceeded:
          compilation.outputLimitExceeded ||
          testCaseResults.some((result) => result.outputLimitExceeded),
        testCaseResults
      };
    } finally {
      await rm(compiledWorkspace, {
        recursive: true,
        force: true
      });
    }
  }
}
