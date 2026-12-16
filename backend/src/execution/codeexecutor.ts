import type {
  ExecutionInput,
  ExecutionResult
} from "./executiontypes.js";

export interface CodeExecutor {
  execute(input: ExecutionInput): Promise<ExecutionResult>;
}