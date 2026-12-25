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

const JAVA_IMAGE = "eclipse-temurin:21-jdk";
const COMPILATION_TIME_LIMIT_MS = 30_000;
const COMPILATION_MEMORY_LIMIT_MB = 512;

function getCompilationError(stdout: string, stderr: string): string {
  return [stdout, stderr].filter(Boolean).join("\n") || "Compilation failed";
}

export class JavaExecutor implements CodeExecutor {
  async execute(input: ExecutionInput): Promise<ExecutionResult> {
    const compiledWorkspace = await mkdtemp(
      join(tmpdir(), "cloudjudge-java-")
    );

    try {
      await writeFile(
        join(compiledWorkspace, "Main.java"),
        input.sourceCode,
        "utf-8"
      );

      const compilation = await runInDocker({
        image: JAVA_IMAGE,
        command: [
          "javac",
          "-encoding",
          "UTF-8",
          "-proc:none",
          "-d",
          "/workspace",
          "/workspace/Main.java"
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
      const javaHeapLimitMb = Math.max(
        8,
        Math.floor(input.memoryLimitMb * 0.6)
      );

      for (const testCase of input.testCases) {
        const testWorkspace = await mkdtemp(
          join(tmpdir(), "cloudjudge-java-test-")
        );

        try {
          const result = await runInDocker({
            image: JAVA_IMAGE,
            command: [
              "java",
              "-XX:ActiveProcessorCount=1",
              `-Xmx${javaHeapLimitMb}m`,
              "-cp",
              "/judge",
              "Main"
            ],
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
