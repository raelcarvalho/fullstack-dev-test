import { spawn, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { E2E_BACKEND_PORT, E2E_DIST_DIR, E2E_RATE_LIMITED_BACKEND_PORT, E2E_WEB_PORT } from "./e2e-config.mjs";

const webDirectory = join(dirname(fileURLToPath(import.meta.url)), "..");
const rootDirectory = join(webDirectory, "..");
const backendDirectory = join(rootDirectory, "backend");
const detached = process.platform !== "win32";

function start(args, cwd, env) {
  return spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    detached,
    stdio: "ignore",
  });
}

async function waitFor(url) {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    const ready = await fetch(url).then((response) => response.ok, () => false);
    if (ready) return;
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(`Server did not start: ${url}`);
}

function stop(child) {
  if (!child.pid) return;
  if (process.platform === "win32") {
    spawnSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], { stdio: "ignore" });
    return;
  }
  try {
    process.kill(-child.pid, "SIGTERM");
  } catch {
    child.kill("SIGTERM");
  }
}

function startBackend(port, rateLimitMax) {
  return start(["--import", "tsx", "src/server.ts"], backendDirectory, {
    HOST: "127.0.0.1",
    PORT: port,
    FRONTEND_ORIGIN: `http://localhost:${E2E_WEB_PORT}`,
    LLM_MODE: "demo",
    CACHE_ENABLED: "false",
    RATE_LIMIT_MAX: rateLimitMax,
  });
}

const backend = startBackend(E2E_BACKEND_PORT, "100");
const rateLimitedBackend = startBackend(E2E_RATE_LIMITED_BACKEND_PORT, "1");
const web = start(
  [join(rootDirectory, "node_modules", "next", "dist", "bin", "next"), "start", "--hostname", "127.0.0.1", "--port", E2E_WEB_PORT],
  webDirectory,
  { NEXT_DIST_DIR: E2E_DIST_DIR },
);

let exitCode = 1;
try {
  await Promise.all([
    waitFor(`http://127.0.0.1:${E2E_BACKEND_PORT}/health`),
    waitFor(`http://127.0.0.1:${E2E_RATE_LIMITED_BACKEND_PORT}/health`),
    waitFor(`http://localhost:${E2E_WEB_PORT}`),
  ]);
  const playwright = spawnSync(
    process.execPath,
    [join(rootDirectory, "node_modules", "@playwright", "test", "cli.js"), "test"],
    { cwd: webDirectory, stdio: "inherit", env: { ...process.env, E2E_RATE_LIMITED_API_URL: `http://127.0.0.1:${E2E_RATE_LIMITED_BACKEND_PORT}` } },
  );
  exitCode = playwright.status ?? 1;
} finally {
  stop(web);
  stop(backend);
  stop(rateLimitedBackend);
}

process.exit(exitCode);
