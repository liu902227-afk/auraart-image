import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [service, command = "dev", ...args] = process.argv.slice(2);
const validServices = new Set(["user", "admin"]);

if (!validServices.has(service)) {
  console.error("Usage: node scripts/service-runner.mjs <user|admin> <dev|build|start> [...next args]");
  process.exit(1);
}

const rootDir = resolve(fileURLToPath(import.meta.url), "..", "..");
const nextCli = resolve(rootDir, "node_modules", "next", "dist", "bin", "next");
const child = spawn(process.execPath, [nextCli, command, ...args], {
  stdio: "inherit",
  shell: false,
  env: {
    ...process.env,
    AURAART_SERVICE: service
  }
});

child.on("exit", (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exit(code ?? 0);
});
