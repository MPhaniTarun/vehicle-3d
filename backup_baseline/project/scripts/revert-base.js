import { cpSync, existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const projectRoot = path.resolve(currentDir, "..");
const snapshotRoot = path.join(projectRoot, "backup_baseline", "project");
const manifestPath = path.join(projectRoot, "backup_baseline", "manifest.json");

if (!existsSync(snapshotRoot)) {
  console.error("No baseline snapshot found. Run `npm run baseline:refresh` first.");
  process.exit(1);
}

const manifest = existsSync(manifestPath)
  ? JSON.parse(readFileSync(manifestPath, "utf8"))
  : { files: [] };

const baselineEntries = new Set([
  "backup_baseline",
  ...manifest.files,
]);

for (const entry of readdirSync(projectRoot)) {
  if (!baselineEntries.has(entry)) {
    rmSync(path.join(projectRoot, entry), { recursive: true, force: true });
  }
}

const restoreTree = (sourceDir, destinationDir) => {
  for (const entry of readdirSync(sourceDir)) {
    const sourcePath = path.join(sourceDir, entry);
    const destinationPath = path.join(destinationDir, entry);
    const stats = statSync(sourcePath);

    if (stats.isDirectory()) {
      rmSync(destinationPath, { recursive: true, force: true });
      cpSync(sourcePath, destinationPath, { recursive: true });
      continue;
    }

    cpSync(sourcePath, destinationPath);
  }
};

restoreTree(snapshotRoot, projectRoot);
console.log("Project files restored from backup_baseline/project.");
