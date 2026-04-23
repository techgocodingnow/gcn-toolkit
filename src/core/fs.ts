import { chmod, copyFile, mkdir, readFile, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export async function ensureDir(dirPath: string): Promise<void> {
  await mkdir(dirPath, { recursive: true });
}

export async function pathExists(targetPath: string): Promise<boolean> {
  try {
    await stat(targetPath);
    return true;
  } catch {
    return false;
  }
}

export async function readText(targetPath: string, fallback = ""): Promise<string> {
  try {
    return await readFile(targetPath, "utf8");
  } catch {
    return fallback;
  }
}

export async function writeText(targetPath: string, content: string, executable = false): Promise<void> {
  await ensureDir(path.dirname(targetPath));
  await writeFile(targetPath, content, "utf8");
  if (executable) {
    await chmod(targetPath, 0o755);
  }
}

export async function writeJson<T>(targetPath: string, value: T): Promise<void> {
  await writeText(targetPath, `${JSON.stringify(value, null, 2)}\n`);
}

export async function readJson<T>(targetPath: string, fallback: T): Promise<T> {
  const raw = await readText(targetPath, "");
  if (!raw.trim()) {
    return fallback;
  }

  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export async function backupFile(sourcePath: string, backupPath: string): Promise<void> {
  await ensureDir(path.dirname(backupPath));
  await copyFile(sourcePath, backupPath);
}

export async function removeFile(targetPath: string): Promise<void> {
  await rm(targetPath, { force: true });
}
