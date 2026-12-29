import { spawn } from "node:child_process";
import { delimiter, resolve } from "node:path";

import { apiPythonCommand, dashboardEnvironment } from "./python-command.mjs";

const child = spawn(apiPythonCommand(), process.argv.slice(2), {
  cwd: process.cwd(),
  env: {
    ...dashboardEnvironment(),
    PYTHONPATH: [resolve("apps/api"), process.env.PYTHONPATH].filter(Boolean).join(delimiter)
  },
  stdio: "inherit"
});

child.on("error", (error) => {
  console.error(`Could not start Python: ${error.message}`);
  process.exitCode = 1;
});

child.on("close", (code, signal) => {
  process.exitCode = process.exitCode || code || (signal ? 1 : 0);
});
