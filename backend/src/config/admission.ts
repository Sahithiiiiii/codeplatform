import type { Queue } from "bullmq";

export interface AdmissionResult {
  allowed: boolean;
  depth: number;
  maxDepth: number;
  retryAfterSec: number;
}

export function parseMaxQueueDepth(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : fallback;
}

export function evaluateQueueDepth(
  waitingCount: number,
  maxDepth: number,
  retryAfterSec = 10
): AdmissionResult {
  return {
    allowed: waitingCount < maxDepth,
    depth: waitingCount,
    maxDepth,
    retryAfterSec
  };
}

export async function checkQueueAdmission(
  queue: Pick<Queue, "getWaitingCount" | "getDelayedCount">,
  maxDepth: number,
  retryAfterSec = 10
): Promise<AdmissionResult> {
  const [waiting, delayed] = await Promise.all([
    queue.getWaitingCount(),
    queue.getDelayedCount()
  ]);
  return evaluateQueueDepth(waiting + delayed, maxDepth, retryAfterSec);
}
