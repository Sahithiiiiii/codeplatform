
import type { CodeExecutor } from "./codeexecutor.js";
import type { SupportedLanguage } from "./executiontypes.js";

import { PythonExecutor } from "./pythonexecutor.js";
import { JavaExecutor } from "./javaexecutor.js";
import { CppExecutor } from "./cppexecutor.js";
import { PistonExecutor } from "./pistonexecutor.js";

const pythonExecutor = new PythonExecutor();
const javaExecutor = new JavaExecutor();
const cppExecutor = new CppExecutor();

const pistonPythonExecutor = new PistonExecutor("PYTHON");
const pistonJavaExecutor = new PistonExecutor("JAVA");
const pistonCppExecutor = new PistonExecutor("CPP");

export function getExecutor(
  language: SupportedLanguage
): CodeExecutor {
  const usePiston = process.env.EXECUTION_DRIVER?.trim().toLowerCase() === "piston";

  switch (language) {
    case "PYTHON":
      return usePiston ? pistonPythonExecutor : pythonExecutor;

    case "JAVA":
      return usePiston ? pistonJavaExecutor : javaExecutor;

    case "CPP":
      return usePiston ? pistonCppExecutor : cppExecutor;

    default:
      throw new Error("UNSUPPORTED_LANGUAGE");
  }
}
