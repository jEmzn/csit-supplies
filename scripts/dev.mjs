import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

const services = [
  { name: "server", script: "start:dev" },
  { name: "web", script: "dev" },
];
const isWindows = process.platform === "win32";
const children = [];
let stopping = false;

function signalGroup(pid, signal) {
  try {
    process.kill(-pid, signal);
    return true;
  } catch (error) {
    if (error.code === "ESRCH") return false;
    throw error;
  }
}

function stop(exitCode) {
  if (stopping) return;
  stopping = true;
  process.exitCode = exitCode;

  if (isWindows) {
    for (const child of children) {
      if (!child.pid || child.exitCode !== null || child.signalCode !== null) continue;
      const taskkill = spawn("taskkill.exe", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
      taskkill.on("error", () => child.kill());
    }
    return;
  }

  const groups = children.map((child) => child.pid).filter(Boolean);
  const activeGroups = groups.filter((pid) => signalGroup(pid, "SIGTERM"));
  if (activeGroups.length === 0) return;

  // npm starts watcher processes of its own. Wait for the whole group to exit.
  const deadline = Date.now() + 4000;
  const timer = setInterval(() => {
    const remaining = activeGroups.filter((pid) => signalGroup(pid, 0));
    if (remaining.length === 0) {
      clearInterval(timer);
    } else if (Date.now() >= deadline) {
      remaining.forEach((pid) => signalGroup(pid, "SIGKILL"));
      clearInterval(timer);
    }
  }, 100);
}

process.on("SIGINT", () => stop(130));
process.on("SIGTERM", () => stop(143));

for (const { name, script } of services) {
  const cwd = fileURLToPath(new URL(`../${name}/`, import.meta.url));
  const child = spawn(process.execPath, [process.env.npm_execpath, "run", script], {
    cwd,
    detached: !isWindows,
    stdio: "inherit",
  });
  children.push(child);
  child.on("error", (error) => {
    console.error(`[${name}] ${error.message}`);
    stop(1);
  });
  child.on("exit", (code, signal) => {
    if (stopping) return;
    console.error(`[${name}] stopped (${signal ?? code}).`);
    stop(code || 1);
  });
}
