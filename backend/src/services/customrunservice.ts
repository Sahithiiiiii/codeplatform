import { randomUUID } from "node:crypto";

import { customRunQueue } from "../queues/customrunqueue.js";
import {
  createCustomRunRecord,
  deleteCustomRun,
  getCustomRun
} from "../execution/customrunstore.js";
import type { CustomRunRecord } from "../execution/customruntypes.js";
import type { CreateCustomRunInput } from "../validators/customrunvalidator.js";

export async function createCustomRun(
  data: CreateCustomRunInput,
  userId: string
): Promise<CustomRunRecord> {
  const run: CustomRunRecord = {
    id: randomUUID(),
    userId,
    language: data.language,
    sourceCode: data.sourceCode,
    stdin: data.stdin,
    status: "QUEUED",
    createdAt: new Date().toISOString(),
    result: null,
    errorMessage: null
  };

  await createCustomRunRecord(run);

  try {
    await customRunQueue.add(
      "execute-custom-run",
      {
        runId: run.id
      },
      {
        jobId: run.id,
        attempts: 1,
        removeOnComplete: true,
        removeOnFail: true
      }
    );
  } catch (error) {
    await deleteCustomRun(run.id);
    throw new Error("CUSTOM_RUN_QUEUE_UNAVAILABLE", { cause: error });
  }

  return run;
}

export async function getCustomRunForUser(
  runId: string,
  userId: string
): Promise<Omit<CustomRunRecord, "userId" | "sourceCode" | "stdin">> {
  const run = await getCustomRun(runId);

  if (!run || run.userId !== userId) {
    throw new Error("CUSTOM_RUN_NOT_FOUND");
  }

  const {
    userId: _userId,
    sourceCode: _sourceCode,
    stdin: _stdin,
    ...publicRun
  } = run;
  return publicRun;
}
