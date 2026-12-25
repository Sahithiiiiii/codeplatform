import type { CodeExecutor } from "./codeexecutor.js";
import type { ExecutionInput, ExecutionResult, SupportedLanguage } from "./executiontypes.js";

const DEFAULT_PISTON_URL = "https://emkc.org/api/v2/piston/execute";

const PISTON_LANGUAGE_MAP: Record<
  SupportedLanguage,
  { language: string; version: string; fileName: string }
> = {
  PYTHON: { language: "python", version: "*", fileName: "main.py" },
  JAVA: { language: "java", version: "*", fileName: "Main.java" },
  CPP: { language: "c++", version: "*", fileName: "main.cpp" }
};

interface PistonResponse {
  compile?: {
    stdout?: string;
    stderr?: string;
    output?: string;
    code?: number | null;
    signal?: string | null;
  };
  run?: {
    stdout?: string;
    stderr?: string;
    output?: string;
    code?: number | null;
    signal?: string | null;
  };
  message?: string;
}

export class PistonExecutor implements CodeExecutor {
  constructor(private readonly language: SupportedLanguage) {}

  async execute(input: ExecutionInput): Promise<ExecutionResult> {
    const endpoint = process.env.PISTON_API_URL?.trim() || DEFAULT_PISTON_URL;
    const spec = PISTON_LANGUAGE_MAP[this.language];
    const testCaseResults: ExecutionResult["testCaseResults"] = [];

    for (const testCase of input.testCases) {
      const startTime = Date.now();
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: spec.language,
          version: spec.version,
          files: [{ name: spec.fileName, content: input.sourceCode }],
          stdin: testCase.input,
          run_timeout: Math.min(Math.max(input.timeLimitMs, 100), 10_000),
          compile_timeout: 15_000
        })
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`Piston API HTTP ${response.status}: ${text || response.statusText}`);
      }

      const data = (await response.json()) as PistonResponse;
      if (data.message) {
        throw new Error(`Piston API error: ${data.message}`);
      }

      if (data.compile && data.compile.code !== 0) {
        const compileErr =
          [data.compile.stdout, data.compile.stderr].filter(Boolean).join("\n") ||
          data.compile.output ||
          "Compilation failed";
        return {
          compilationError: compileErr,
          compilationTimedOut: data.compile.signal === "SIGKILL",
          outputLimitExceeded: false,
          testCaseResults: []
        };
      }

      const run = data.run ?? {};
      testCaseResults.push({
        testCaseId: testCase.testCaseId,
        stdout: run.stdout ?? "",
        stderr: run.stderr ?? "",
        exitCode: run.code ?? null,
        executionTimeMs: Date.now() - startTime,
        memoryUsedMb: null,
        timedOut: run.signal === "SIGKILL",
        outputLimitExceeded: false
      });
    }

    return {
      compilationError: null,
      compilationTimedOut: false,
      outputLimitExceeded: false,
      testCaseResults
    };
  }
}
