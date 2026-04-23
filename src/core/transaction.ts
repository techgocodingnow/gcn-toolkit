import path from "node:path";

import { backupFile, pathExists, removeFile } from "./fs.js";

export class FileTransaction {
  private readonly backups = new Map<string, string | null>();

  constructor(private readonly backupsDir: string) {}

  async backup(targetPath: string): Promise<void> {
    if (this.backups.has(targetPath)) {
      return;
    }

    if (!(await pathExists(targetPath))) {
      this.backups.set(targetPath, null);
      return;
    }

    const backupPath = path.join(this.backupsDir, `${Date.now()}-${sanitizePath(targetPath)}.bak`);
    await backupFile(targetPath, backupPath);
    this.backups.set(targetPath, backupPath);
  }

  async rollback(): Promise<void> {
    const entries = Array.from(this.backups.entries()).reverse();
    for (const [targetPath, backupPath] of entries) {
      if (backupPath === null) {
        await removeFile(targetPath);
        continue;
      }

      await backupFile(backupPath, targetPath);
    }
  }
}

function sanitizePath(value: string): string {
  return value.replaceAll(/[/:]/g, "_");
}
