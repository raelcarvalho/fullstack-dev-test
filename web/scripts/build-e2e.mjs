import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { E2E_BACKEND_PORT, E2E_DIST_DIR } from "./e2e-config.mjs";

const webDirectory = join(dirname(fileURLToPath(import.meta.url)), "..");
const nextBin = join(webDirectory, "..", "node_modules", "next", "dist", "bin", "next");
const result = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: webDirectory,
  env: { ...process.env, NEXT_DIST_DIR: E2E_DIST_DIR, NEXT_PUBLIC_API_URL: `http://127.0.0.1:${E2E_BACKEND_PORT}` },
  stdio: "inherit",
});

process.exit(result.status ?? 1);
