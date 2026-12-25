import { redis } from "../config/redis.js";
import { CUSTOM_RUN_RESULT_TTL_SECONDS } from "./customrunlimits.js";
import type {
  CustomRunRecord,
  CustomRunResult,
  CustomRunStatus
} from "./customruntypes.js";

function getCustomRunKey(runId: string): string {
  return `custom-run:${runId}`;
}

const TRANSITION_SCRIPT = `
local value = redis.call("GET", KEYS[1])
if not value then
  return false
end

local run = cjson.decode(value)
local currentStatus = run.status
local nextStatus = ARGV[2]

if currentStatus ~= ARGV[1] then
  return false
end

local allowed =
  (currentStatus == "QUEUED" and nextStatus == "RUNNING") or
  (currentStatus == "RUNNING" and
    (nextStatus == "COMPLETED" or nextStatus == "FAILED"))

if not allowed then
  return redis.error_reply("Invalid custom-run state transition")
end

run.status = nextStatus
run.result = cjson.decode(ARGV[3])
run.errorMessage = cjson.decode(ARGV[4])
if nextStatus == "COMPLETED" or nextStatus == "FAILED" then
  run.sourceCode = ""
  run.stdin = ""
end

local updated = cjson.encode(run)
redis.call("SET", KEYS[1], updated, "EX", tonumber(ARGV[5]))
return updated
`;

const FAIL_SCRIPT = `
local value = redis.call("GET", KEYS[1])
if not value then
  return false
end

local run = cjson.decode(value)
if run.status == "QUEUED" then
  run.status = "RUNNING"
elseif run.status ~= "RUNNING" then
  return false
end

run.status = "FAILED"
run.result = cjson.null
run.errorMessage = ARGV[1]
run.sourceCode = ""
run.stdin = ""

local updated = cjson.encode(run)
redis.call("SET", KEYS[1], updated, "EX", tonumber(ARGV[2]))
return updated
`;

export async function createCustomRunRecord(
  record: CustomRunRecord
): Promise<void> {
  const created = await redis.set(
    getCustomRunKey(record.id),
    JSON.stringify(record),
    "EX",
    CUSTOM_RUN_RESULT_TTL_SECONDS,
    "NX"
  );

  if (created !== "OK") {
    throw new Error("CUSTOM_RUN_STATE_ALREADY_EXISTS");
  }
}

export async function getCustomRun(
  runId: string
): Promise<CustomRunRecord | null> {
  const value = await redis.get(getCustomRunKey(runId));

  if (value === null) {
    return null;
  }

  return JSON.parse(value) as CustomRunRecord;
}

export async function deleteCustomRun(runId: string): Promise<void> {
  await redis.del(getCustomRunKey(runId));
}

export async function transitionCustomRun(
  runId: string,
  expectedStatus: CustomRunStatus,
  nextStatus: CustomRunStatus,
  result: CustomRunResult | null,
  errorMessage: string | null
): Promise<CustomRunRecord | null> {
  const updated = await redis.eval(
    TRANSITION_SCRIPT,
    1,
    getCustomRunKey(runId),
    expectedStatus,
    nextStatus,
    JSON.stringify(result),
    JSON.stringify(errorMessage),
    String(CUSTOM_RUN_RESULT_TTL_SECONDS)
  );

  if (typeof updated !== "string") {
    return null;
  }

  return JSON.parse(updated) as CustomRunRecord;
}

export async function markCustomRunFailed(
  runId: string,
  errorMessage: string
): Promise<boolean> {
  const updated = await redis.eval(
    FAIL_SCRIPT,
    1,
    getCustomRunKey(runId),
    errorMessage,
    String(CUSTOM_RUN_RESULT_TTL_SECONDS)
  );

  return typeof updated === "string";
}
