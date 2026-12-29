import { join } from "node:path";

// OpenReview's SDK can otherwise sign in before the form credentials are sent.
export function dashboardEnvironment(env = process.env) {
  return Object.fromEntries(
    Object.entries(env).filter(([key]) => !/^OPENREVIEW_(USERNAME|PASSWORD)$/i.test(key))
  );
}

export function managedVenvPython(root = process.cwd()) {
  return process.platform === "win32"
    ? join(root, ".venv", "Scripts", "python.exe")
    : join(root, ".venv", "bin", "python");
}

export function systemPythonCommand() {
  return process.platform === "win32" ? "python" : "python3";
}

export function useSystemPython() {
  return process.env.ARR_SAC_USE_SYSTEM_PYTHON === "1" || Boolean(process.env.COLAB_RELEASE_TAG);
}

export function apiPythonCommand(root = process.cwd()) {
  return process.env.ARR_SAC_API_PYTHON ??
    (useSystemPython() ? systemPythonCommand() : managedVenvPython(root));
}
