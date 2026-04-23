import os from "node:os";
import path from "node:path";

import type { ToolkitPaths } from "./types.js";

export function resolveToolkitPaths(homeDir = os.homedir()): ToolkitPaths {
  const rootDir = path.join(homeDir, ".gcn-toolkit");
  return {
    homeDir,
    rootDir,
    manifestPath: path.join(rootDir, "install-manifest.json"),
    logsDir: path.join(rootDir, "logs"),
    backupsDir: path.join(rootDir, "backups"),
    runtimeDir: path.join(rootDir, "runtime"),
    promptsDir: path.join(rootDir, "prompts"),
    pluginsDir: path.join(rootDir, "plugins"),
    dataDir: path.join(rootDir, "data"),
    binDir: path.join(rootDir, "bin")
  };
}
