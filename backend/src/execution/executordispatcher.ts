
import type { CodeExecutor } from "./codeexecutor.js";
import type { SupportedLanguage } from "./executiontypes.js";

import { PythonExecutor } from "./pythonexecutor.js";

const pythonExecutor = new PythonExecutor();

export function getExecutor(
  language: SupportedLanguage
): CodeExecutor {
  switch (language) {
    case "PYTHON":
      return pythonExecutor;

    case "JAVA":
      throw new Error("JAVA_EXECUTOR_NOT_IMPLEMENTED");

    case "CPP":
      throw new Error("CPP_EXECUTOR_NOT_IMPLEMENTED");

    default:
      throw new Error("UNSUPPORTED_LANGUAGE");
  }
}
