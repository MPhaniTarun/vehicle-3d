import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const projectRoot = path.resolve(currentDir, "..");
const sourceDir = path.join(projectRoot, "assets", "rimac");
const targetDir = path.join(projectRoot, "public", "models", "rimac");

if (!existsSync(sourceDir)) {
  console.error("Missing source asset directory:", sourceDir);
  process.exit(1);
}

mkdirSync(path.dirname(targetDir), { recursive: true });
rmSync(targetDir, { recursive: true, force: true });
cpSync(sourceDir, targetDir, { recursive: true });

console.log(`Synced assets to ${path.relative(projectRoot, targetDir)}`);
