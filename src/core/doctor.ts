import os from "node:os";

import type { CommandRunner, DoctorCheck } from "./types.js";

export async function runDoctor(runner: CommandRunner): Promise<DoctorCheck[]> {
  const checks: DoctorCheck[] = [];

  checks.push({
    id: "platform",
    label: "Platform",
    status: process.platform === "darwin" ? "ok" : "error",
    message: process.platform === "darwin" ? "macOS detected." : `Unsupported platform: ${process.platform}.`
  });

  const major = Number.parseInt(process.versions.node.split(".")[0] ?? "0", 10);
  checks.push({
    id: "node",
    label: "Node.js",
    status: major >= 20 ? "ok" : "error",
    message: `Detected ${process.versions.node}; v20+ is required.`
  });

  checks.push(await checkCommand(runner, "npm", ["--version"], "npm", "npm is available."));
  checks.push(await checkCommand(runner, "curl", ["--version"], "curl", "curl is available."));
  checks.push(await checkCommand(runner, "xcode-select", ["-p"], "Command Line Tools", "xcode-select is configured."));

  const brewCheck = await checkCommand(runner, "brew", ["--version"], "Homebrew", "Homebrew is installed.");
  if (brewCheck.status !== "ok") {
    brewCheck.status = "warn";
    brewCheck.message = "Homebrew is missing and can be installed by the CLI.";
  }
  checks.push(brewCheck);

  checks.push({
    id: "shell",
    label: "Shell",
    status: "ok",
    message: `${process.env.SHELL ?? os.userInfo().shell ?? "Unknown shell"} detected.`
  });

  return checks;
}

async function checkCommand(
  runner: CommandRunner,
  command: string,
  args: string[],
  label: string,
  successMessage: string
): Promise<DoctorCheck> {
  const result = await runner.run(command, args);
  return {
    id: command,
    label,
    status: result.exitCode === 0 ? "ok" : "warn",
    message: result.exitCode === 0 ? successMessage : `${command} is not available yet.`
  };
}
