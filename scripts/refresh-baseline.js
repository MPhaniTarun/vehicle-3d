import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const projectRoot = path.resolve(currentDir, "..");
const backupRoot = path.join(projectRoot, "backup_baseline");
const snapshotRoot = path.join(backupRoot, "project");
const exclusions = new Set(["backup_baseline", "node_modules", "dist"]);
const copiedFiles = [];

const copyProjectTree = (sourceDir, destinationDir, relativeDir = "") => {
  mkdirSync(destinationDir, { recursive: true });
  const entries = readdirSync(sourceDir);

  for (const entry of entries) {
    if (exclusions.has(entry)) {
      continue;
    }

    const sourcePath = path.join(sourceDir, entry);
    const stats = statSync(sourcePath);
    const relativePath = path.join(relativeDir, entry);
    const destinationPath = path.join(destinationDir, entry);

    if (stats.isDirectory()) {
      copyProjectTree(sourcePath, destinationPath, relativePath);
      continue;
    }

    cpSync(sourcePath, destinationPath);
    copiedFiles.push(relativePath);
  }
};

mkdirSync(backupRoot, { recursive: true });
rmSync(snapshotRoot, { recursive: true, force: true });
copyProjectTree(projectRoot, snapshotRoot);

writeFileSync(
  path.join(backupRoot, "manifest.json"),
  `${JSON.stringify({ createdAt: new Date().toISOString(), files: copiedFiles }, null, 2)}\n`,
);

if (!existsSync(snapshotRoot)) {
  console.error("Failed to create baseline snapshot.");
  process.exit(1);
}

console.log(`Baseline refreshed with ${copiedFiles.length} files.`);
