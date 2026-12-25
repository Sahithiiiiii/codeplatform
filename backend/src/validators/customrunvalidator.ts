import { z } from "zod";

import {
  MAX_CUSTOM_RUN_SOURCE_BYTES,
  MAX_CUSTOM_RUN_STDIN_BYTES
} from "../execution/customrunlimits.js";

function utf8String(maxBytes: number, message: string) {
  return z.string().refine(
    (value) => Buffer.byteLength(value, "utf8") <= maxBytes,
    message
  );
}

export const createCustomRunSchema = z.object({
  language: z.enum(["PYTHON", "JAVA", "CPP"]),
  sourceCode: utf8String(
    MAX_CUSTOM_RUN_SOURCE_BYTES,
    "Source code is too large"
  ).min(1, "Source code cannot be empty"),
  stdin: utf8String(
    MAX_CUSTOM_RUN_STDIN_BYTES,
    "Input is too large"
  )
}).strict();

export type CreateCustomRunInput = z.infer<typeof createCustomRunSchema>;
