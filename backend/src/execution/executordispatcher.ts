
import type { CodeExecutor } from "./codeexecutor.js";
import type { SupportedLanguage } from "./executiontypes.js";

import { PythonExecutor } from "./pythonexecutor.js";
import { JavaExecutor } from "./javaexecutor.js";
import { CppExecutor } from "./cppexecutor.js";

const pythonExecutor = new PythonExecutor();
const javaExecutor = new JavaExecutor();
const cppExecutor = new CppExecutor();

export function getExecutor(
  language: SupportedLanguage
): CodeExecutor {
  switch (language) {
    case "PYTHON":
      return pythonExecutor;

    case "JAVA":
      return javaExecutor;

    case "CPP":
      return cppExecutor;

    default:
      throw new Error("UNSUPPORTED_LANGUAGE");
  }
}
