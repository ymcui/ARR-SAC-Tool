import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";

import { createNpmInvocation } from "./npm-invocation.mjs";
import { terminateProcessTree } from "./process-tree.mjs";
import { apiPythonCommand, dashboardEnvironment } from "./python-command.mjs";

const root = process.cwd();
const apiHost = process.env.ARR_SAC_API_HOST ?? "127.0.0.1";
const apiPort = process.env.ARR_SAC_API_PORT ?? "8001";
const webPort = process.env.ARR_SAC_WEB_PORT ?? "8000";
const apiPython = apiPythonCommand(root);

const commands = [
  {
    name: "api",
    command: apiPython,
    args: [
      "-m",
      "uvicorn",
      "arr_sac_tool.main:create_app",
      "--factory",
      "--app-dir",
      "apps/api",
      "--host",
      apiHost,
      "--port",
      apiPort,
      "--reload",
      "--reload-dir",
      "apps/api"
    ]
  },
  {
    name: "web",
    ...createNpmInvocation(["run", "dev", "--workspace", "@arr-sac/web"])
  }
];

const children = new Map();
const processTrees = new Map();
let shuttingDown = false;
let forcedKillTimer = null;
let exitCode = 0;

function writePrefixed(target, prefix, line) {
  target.write(`[${prefix}] ${line}\n`);
}

function pipeOutput(stream, target, prefix) {
  let buffer = "";
  stream.setEncoding("utf8");

  stream.on("data", (chunk) => {
    buffer += chunk;

    while (true) {
      const newlineIndex = buffer.indexOf("\n");
      if (newlineIndex === -1) {
        break;
      }

      const line = buffer.slice(0, newlineIndex).replace(/\r$/, "");
      buffer = buffer.slice(newlineIndex + 1);
      writePrefixed(target, prefix, line);
    }
  });

  stream.on("end", () => {
    if (buffer) {
      writePrefixed(target, prefix, buffer.replace(/\r$/, ""));
      buffer = "";
    }
  });
}

function finalizeIfDone() {
  if (children.size !== 0 || forcedKillTimer) {
    return;
  }

  process.exit(exitCode);
}

function shutdown(signal) {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;

  if (!exitCode) {
    exitCode = signal === "SIGINT" ? 130 : 143;
  }

  for (const [name, tree] of processTrees) {
    const terminated = terminateProcessTree(tree, signal);
    if (process.platform === "win32" && terminated) {
      processTrees.delete(name);
    }
  }

  if (processTrees.size === 0) {
    finalizeIfDone();
    return;
  }

  forcedKillTimer = setTimeout(() => {
    for (const tree of processTrees.values()) {
      terminateProcessTree(tree, "SIGKILL");
    }
    processTrees.clear();
    forcedKillTimer = null;
    finalizeIfDone();
  }, 2000);
}

function spawnCommand({ name, command, args }) {
  const child = spawn(command, args, {
    cwd: root,
    env: dashboardEnvironment(),
    stdio: ["inherit", "pipe", "pipe"],
    detached: process.platform !== "win32"
  });

  children.set(name, child);
  if (Number.isInteger(child.pid)) {
    processTrees.set(name, { child, pid: child.pid });
  }

  pipeOutput(child.stdout, process.stdout, name);
  pipeOutput(child.stderr, process.stderr, name);

  child.on("error", (error) => {
    writePrefixed(process.stderr, name, `Process error: ${error.message}`);
    exitCode = exitCode || 1;
    shutdown("SIGTERM");
  });

  child.on("close", (code, signal) => {
    children.delete(name);

    if (!shuttingDown) {
      exitCode = code ?? (signal ? 1 : 0);
      shutdown("SIGTERM");
    }

    finalizeIfDone();
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

if (Number(apiPort) === Number(webPort)) {
  console.error("Development requires different ARR_SAC_WEB_PORT and ARR_SAC_API_PORT values.");
  process.exit(1);
}

// The web port is also the Console readiness signal. Avoid showing a login
// form while Python is still starting or has failed to bind the API port.
spawnCommand(commands[0]);
const deadline = Date.now() + 30000;
while (!shuttingDown) {
  try {
    const health = await fetch(`http://${apiHost}:${apiPort}/api/health`, {
      signal: AbortSignal.timeout(1000), redirect: "error"
    });
    if (health.ok && (await health.json()).backend === "fastapi") {
      if (!shuttingDown) spawnCommand(commands[1]);
      break;
    }
  } catch {
    // The reloader binds before its worker can answer requests.
  }
  if (Date.now() >= deadline) {
    console.error("The development API did not become ready within 30 seconds.");
    exitCode = 1;
    shutdown("SIGTERM");
    break;
  }
  await delay(150);
}
