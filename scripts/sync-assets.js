import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const currentFile = fileURLToPath(import.meta.url);
const currentDir = path.dirname(currentFile);
const projectRoot = path.resolve(currentDir, "..");
const sourceDir = path.join(projectRoot, "assets", "rimac");
const targetDir = path.join(projectRoot, "public", "models", "rimac");
const sourceGlb = path.join(projectRoot, "assets", "rimac", "source", "rimac.glb");
const targetGlb = path.join(projectRoot, "public", "rimac.glb");
const sourceTexturesDir = path.join(projectRoot, "assets", "rimac", "textures");
const targetTexturesDir = path.join(projectRoot, "public", "textures");
const mediapipeSourceDir = path.join(projectRoot, "node_modules", "@mediapipe", "hands");
const mediapipeTargetDir = path.join(projectRoot, "public", "mediapipe", "hands");

if (!existsSync(sourceDir)) {
  console.error("Missing source asset directory:", sourceDir);
  process.exit(1);
}

mkdirSync(path.dirname(targetDir), { recursive: true });
rmSync(targetDir, { recursive: true, force: true });
cpSync(sourceDir, targetDir, { recursive: true });

if (existsSync(sourceGlb)) {
  cpSync(sourceGlb, targetGlb);
}

if (existsSync(sourceTexturesDir)) {
  rmSync(targetTexturesDir, { recursive: true, force: true });
  cpSync(sourceTexturesDir, targetTexturesDir, { recursive: true });
}

if (existsSync(mediapipeSourceDir)) {
  mkdirSync(path.dirname(mediapipeTargetDir), { recursive: true });
  rmSync(mediapipeTargetDir, { recursive: true, force: true });
  cpSync(mediapipeSourceDir, mediapipeTargetDir, { recursive: true });
}

console.log(`Synced assets to ${path.relative(projectRoot, targetDir)}`);
