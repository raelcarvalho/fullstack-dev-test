import { copyFileSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const rootDirectory = join(dirname(fileURLToPath(import.meta.url)), "..");

const envFiles = [
  { example: "backend/.env.example", target: "backend/.env" },
  { example: "web/.env.example", target: "web/.env.local" },
];

for (const { example, target } of envFiles) {
  const examplePath = join(rootDirectory, example);
  const targetPath = join(rootDirectory, target);

  if (!existsSync(examplePath)) {
    console.log(`skip ${example} (not found)`);
    continue;
  }

  if (existsSync(targetPath)) {
    console.log(`keep ${relative(rootDirectory, targetPath)} (already exists)`);
    continue;
  }

  copyFileSync(examplePath, targetPath);
  console.log(`created ${relative(rootDirectory, targetPath)}`);
}
