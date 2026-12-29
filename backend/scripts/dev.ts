import { spawn, type ChildProcess } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const frontendDir = path.resolve(backendDir, "..", "frontend");
const isWindows = process.platform === "win32";

function prefixStream(
  stream: NodeJS.ReadableStream | null,
  label: string,
  target: NodeJS.WriteStream
): void {
  if (!stream) {
    return;
  }
  let buffer = "";
  stream.on("data", (chunk: Buffer | string) => {
    buffer += chunk.toString();
    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      target.write(`[${label}] ${line}\n`);
    }
  });
  stream.on("end", () => {
    if (buffer.length > 0) {
      target.write(`[${label}] ${buffer}\n`);
    }
  });
}

function startApp(label: string, cwd: string): ChildProcess {
  const executable = isWindows ? "pnpm.cmd" : "pnpm";
  const child = spawn(executable, ["run", "dev"], {
    cwd,
    stdio: ["ignore", "pipe", "pipe"],
    shell: isWindows,
  });

  prefixStream(child.stdout, label, process.stdout);
  prefixStream(child.stderr, label, process.stderr);

  return child;
}

const children: ChildProcess[] = [
  startApp("backend", backendDir),
  startApp("frontend", frontendDir),
];

let shuttingDown = false;

function shutdown(exitCode: number): void {
  if (shuttingDown) {
    return;
  }
  shuttingDown = true;
  for (const child of children) {
    if (!child.killed) {
      child.kill("SIGTERM");
    }
  }
  process.exit(exitCode);
}

for (const child of children) {
  child.on("exit", (code) => {
    if (!shuttingDown && code !== 0) {
      shutdown(code ?? 1);
    }
  });
}

process.on("SIGINT", () => shutdown(0));
process.on("SIGTERM", () => shutdown(0));
