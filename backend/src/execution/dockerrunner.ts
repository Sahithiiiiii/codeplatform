
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { StringDecoder } from "node:string_decoder";

export interface DockerRunInput {
  image: string;
  command: string[];
  stdin: string;
  workspace: string;
  readOnlyMounts?: Array<{
    source: string;
    target: string;
  }>;
  timeLimitMs: number;
  memoryLimitMb: number;
}

export interface DockerRunResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
  executionTimeMs: number;
  timedOut: boolean;
  outputLimitExceeded: boolean;
}

export const MAX_OUTPUT_BYTES = 1024 * 1024;

export interface DockerOutputCapture {
  stdout: string;
  stderr: string;
  stdoutDecoder: StringDecoder;
  stderrDecoder: StringDecoder;
  outputBytes: number;
  outputLimitExceeded: boolean;
}

export function createDockerOutputCapture(): DockerOutputCapture {
  return {
    stdout: "",
    stderr: "",
    stdoutDecoder: new StringDecoder("utf8"),
    stderrDecoder: new StringDecoder("utf8"),
    outputBytes: 0,
    outputLimitExceeded: false
  };
}

export function appendDockerOutput(
  capture: DockerOutputCapture,
  stream: "stdout" | "stderr",
  chunk: Buffer
): boolean {
  capture.outputBytes += chunk.byteLength;

  if (capture.outputBytes > MAX_OUTPUT_BYTES) {
    capture.outputLimitExceeded = true;
    return true;
  }

  const decoder = stream === "stdout" ? capture.stdoutDecoder : capture.stderrDecoder;
  capture[stream] += decoder.write(chunk);
  return false;
}

export function getDockerOutput(
  capture: DockerOutputCapture
): Pick<DockerRunResult, "stdout" | "stderr" | "outputLimitExceeded"> {
  const stdout = capture.stdout + capture.stdoutDecoder.end();
  const stderr = capture.stderr + capture.stderrDecoder.end();
  return {
    stdout,
    stderr: capture.outputLimitExceeded
      ? `${stderr}\nOutput limit exceeded`
      : stderr,
    outputLimitExceeded: capture.outputLimitExceeded
  };
}

export function runInDocker(
  input: DockerRunInput
): Promise<DockerRunResult> {
  return new Promise((resolve, reject) => {
    if (
      !input.command.length ||
      input.timeLimitMs <= 0 ||
      input.memoryLimitMb <= 0
    ) {
      reject(new Error("Invalid Docker execution configuration"));
      return;
    }

    const containerName = `cloudjudge-${randomUUID()}`;
    const startTime = Date.now();

    const output = createDockerOutputCapture();
    let timedOut = false;
    let killRequested = false;

    const userArgs =
      typeof process.getuid === "function" && typeof process.getgid === "function"
        ? ["--user", `${process.getuid()}:${process.getgid()}`]
        : [];

    const args = [
      "run",
      "--name", containerName,
      "--rm",
      "-i",
      "--network", "none",
      ...userArgs,
      "--memory", `${input.memoryLimitMb}m`,
      "--memory-swap", `${input.memoryLimitMb}m`,
      "--cpus", "1",
      "--pids-limit", "64",
      "--cap-drop", "ALL",
      "--security-opt", "no-new-privileges",
      "--read-only",
      "--tmpfs", "/tmp:rw,noexec,nosuid,size=64m,mode=1777",
      "--mount",
      `type=bind,source=${input.workspace},target=/workspace`,
      ...(input.readOnlyMounts ?? []).flatMap((mount) => [
        "--mount",
        `type=bind,source=${mount.source},target=${mount.target},readonly`
      ]),
      "--workdir", "/workspace",
      input.image,
      ...input.command
    ];

    const child = spawn("docker", args, {
      stdio: ["pipe", "pipe", "pipe"],
      shell: false
    });

    const killContainer = () => {
      if (killRequested) return;

      killRequested = true;

      const killer = spawn("docker", ["kill", containerName], {
        stdio: "ignore",
        shell: false
      });

      killer.on("error", () => {
        console.error("Unable to send Docker kill command");
        child.kill();
      });

      killer.on("close", (exitCode) => {
        if (exitCode !== 0) {
          child.kill();
        }
      });
    };

    const timer = setTimeout(() => {
      timedOut = true;
      killContainer();
    }, input.timeLimitMs);

    child.stdout.on("data", (chunk: Buffer) => {
      if (appendDockerOutput(output, "stdout", chunk)) {
        killContainer();
      }
    });

    child.stderr.on("data", (chunk: Buffer) => {
      if (appendDockerOutput(output, "stderr", chunk)) {
        killContainer();
      }
    });

    // Guard against EPIPE when the container exits before consuming large stdin.
    child.stdin.on("error", () => {});

    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });

    child.on("close", (exitCode) => {
      clearTimeout(timer);

      resolve({
        ...getDockerOutput(output),
        exitCode,
        executionTimeMs: Date.now() - startTime,
        timedOut
      });
    });

    child.stdin.end(input.stdin);
  });
}
