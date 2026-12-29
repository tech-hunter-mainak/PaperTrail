import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frontendDir = path.resolve(backendDir, "..", "frontend");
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

function ensureEnvFile(appDir: string, label: string): string {
  const envPath = path.join(appDir, ".env");
  const examplePath = path.join(appDir, ".env.example");

  if (fs.existsSync(envPath)) {
    console.log(`Keeping existing ${label}/.env`);
  } else {
    if (!fs.existsSync(examplePath)) {
      console.error(`Missing ${label}/.env.example`);
      process.exit(1);
    }
    fs.copyFileSync(examplePath, envPath);
    console.log(`Created ${label}/.env from ${label}/.env.example`);
  }

  return envPath;
}

function parseEnvFile(filePath: string): Record<string, string> {
  const content = fs.readFileSync(filePath, "utf8");
  const values: Record<string, string> = {};

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }
    const separatorIndex = line.indexOf("=");
    if (separatorIndex === -1) {
      continue;
    }
    const key = line.slice(0, separatorIndex).trim();
    let value = line.slice(separatorIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }

  return values;
}

export function assertLocalDatabaseUrl(varName: string, rawUrl: string | undefined): void {
  if (!rawUrl) {
    console.error(`Missing ${varName} in backend/.env. Refusing to continue.`);
    process.exit(1);
  }

  let hostname: string;
  try {
    const parsed = new URL(rawUrl);
    hostname = parsed.hostname.toLowerCase();
  } catch {
    console.error(`Invalid URL in ${varName} inside backend/.env. Refusing to continue.`);
    process.exit(1);
  }

  const localHosts = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
  if (!localHosts.has(hostname)) {
    console.error(
      `Refusing to seed or migrate non-local database (${varName} points to "${hostname}").`
    );
    process.exit(1);
  }
}

const SUPABASE_EXCLUDED_CONTAINERS = [
  "gotrue",
  "realtime",
  "storage-api",
  "imgproxy",
  "kong",
  "mailpit",
  "postgrest",
  "postgres-meta",
  "studio",
  "edge-runtime",
  "logflare",
  "vector",
  "supavisor",
].join(",");

function isDockerReady(): boolean {
  const check = spawnSync("docker", ["info"], {
    cwd: backendDir,
    stdio: "ignore",
    shell: isWindows,
  });
  return check.status === 0;
}

function ensureDockerRunning(): void {
  if (isDockerReady()) {
    return;
  }

  console.log("Docker engine is not running yet. Attempting `docker desktop start`...");
  spawnSync("docker", ["desktop", "start"], {
    cwd: backendDir,
    stdio: "inherit",
    shell: isWindows,
  });

  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (isDockerReady()) {
      return;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 2000);
  }

  console.error(
    "Error: Docker Desktop is not running. Start Docker Desktop, wait until its engine is ready, and re-run `pnpm --dir backend run setup`."
  );
  process.exit(1);
}

function main(): void {
  console.log("1. Installing backend packages with pnpm...");
  run("pnpm", ["install"], backendDir);

  if (fs.existsSync(path.join(frontendDir, "package.json"))) {
    console.log("2. Installing frontend packages with pnpm...");
    run("pnpm", ["install"], frontendDir);
  }

  console.log("3. Checking .env files...");
  const backendEnvPath = ensureEnvFile(backendDir, "backend");
  if (fs.existsSync(path.join(frontendDir, ".env.example"))) {
    ensureEnvFile(frontendDir, "frontend");
  }

  const backendEnv = parseEnvFile(backendEnvPath);
  assertLocalDatabaseUrl("DATABASE_URL", backendEnv.DATABASE_URL);
  assertLocalDatabaseUrl("DIRECT_URL", backendEnv.DIRECT_URL);

  console.log("4. Checking Docker daemon and starting local Supabase...");
  ensureDockerRunning();
  run(
    "pnpm",
    ["dlx", "supabase", "start", "--exclude", SUPABASE_EXCLUDED_CONTAINERS],
    backendDir
  );

  console.log("5. Generating Prisma client and running migrations...");
  run("pnpm", ["run", "db:generate"], backendDir);
  run("pnpm", ["run", "db:migrate"], backendDir);

  console.log("6. Seeding local database...");
  run("pnpm", ["run", "db:seed"], backendDir);

  console.log("Setup complete.");
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === currentFile) {
  main();
}
