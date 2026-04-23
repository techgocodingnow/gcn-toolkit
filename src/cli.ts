#!/usr/bin/env node

import packageJson from "../package.json" with { type: "json" };
import { ExecaCommandRunner } from "./core/command-runner.js";
import { runInstaller } from "./core/installer.js";
import { InquirerPromptClient } from "./core/prompts.js";
import { addons } from "./registry/addons.js";
import { agentDefinitions } from "./registry/agents.js";

async function main(): Promise<void> {
  try {
    await runInstaller({
      runner: new ExecaCommandRunner(),
      prompts: new InquirerPromptClient(),
      agents: agentDefinitions,
      addons,
      version: packageJson.version
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error(`\nInstallation failed: ${message}`);
    process.exitCode = 1;
  }
}

void main();
