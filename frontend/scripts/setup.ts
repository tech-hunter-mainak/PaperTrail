import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const frontendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const isWindows = process.platform === "win32";

function run(command: string, args: string[], cwd: string): void {
  const executable = isWindows && command === "pnpm" ? "pnpm.cmd" : command;
  const result = spawnSync(executable, args, {
    cwd,
    stdio: "inherit",
    shell: isWindows,
  });

  if (result.error) {
    console.error(`Failed to start command "${command}": ${result.error.message}`);
    process.exit(1);
  }

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function main(): void {
  console.log("1. Installing frontend packages with pnpm...");
  run("pnpm", ["install"], frontendDir);

  const envPath = path.join(frontendDir, ".env");
  const examplePath = path.join(frontendDir, ".env.example");
  if (fs.existsSync(envPath)) {
    console.log("Keeping existing frontend/.env");
  } else {
    if (!fs.existsSync(examplePath)) {
      console.error("Missing frontend/.env.example");
      process.exit(1);
    }
    fs.copyFileSync(examplePath, envPath);
    console.log("Created frontend/.env from frontend/.env.example");
  }

  console.log("Frontend setup complete.");
}

main();
