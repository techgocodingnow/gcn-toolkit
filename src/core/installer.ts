import os from "node:os";
import path from "node:path";

import { ensureDir, pathExists } from "./fs.js";
import { loadManifest, registerAddonInstall, saveManifest } from "./manifest.js";
import { buildInstallPlan } from "./plan.js";
import { printDoctorResults, printPlan, printVerification, printWelcome } from "./output.js";
import { resolveToolkitPaths } from "./paths.js";
import type { AddonDefinition, AddonId, AgentDefinition, AgentId, PromptClient, RuntimeContext, SelectedAddon } from "./types.js";

export async function runInstaller({
  runner,
  prompts,
  agents,
  addons,
  version,
  cwd = process.cwd(),
  homeDir = os.homedir()
}: {
  runner: RuntimeContext["runner"];
  prompts: PromptClient;
  agents: AgentDefinition[];
  addons: AddonDefinition[];
  version: string;
  cwd?: string;
  homeDir?: string;
}): Promise<void> {
  const paths = resolveToolkitPaths(homeDir);
  const context: RuntimeContext = { cwd, paths, runner };

  await bootstrapToolkitDirs(paths);
  printWelcome(version);

  const { runDoctor } = await import("./doctor.js");
  const doctorResults = await runDoctor(runner);
  printDoctorResults(doctorResults);

  const hardFailure = doctorResults.some((result) => result.status === "error");
  if (hardFailure) {
    throw new Error("Environment checks failed. Resolve the errors above and retry.");
  }

  const brewInstalled = doctorResults.find((result) => result.id === "brew")?.status === "ok";
  if (!brewInstalled) {
    const shouldInstallBrew = await prompts.confirm("Homebrew is missing. Install it now?", true);
    if (shouldInstallBrew) {
      const install = await runner.run("/bin/bash", [
        "-c",
        "curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh | /bin/bash"
      ]);
      if (install.exitCode !== 0) {
        throw new Error(install.stderr || "Homebrew installation failed.");
      }
    }
  }

  const selectedAgentId = await prompts.select<AgentId>(
    "Choose the agent to configure",
    await Promise.all(
      agents.map(async (agent) => {
        const detection = await agent.detect(context);
        return {
          value: agent.id,
          name: agent.label,
          description: detection.installed
            ? "CLI detected."
            : `CLI missing. Will offer setup via: ${agent.installCommand.command} ${agent.installCommand.args.join(" ")}`
        };
      })
    )
  );
  const agent = agents.find((entry) => entry.id === selectedAgentId);
  if (!agent) {
    throw new Error(`Unknown agent: ${selectedAgentId}`);
  }

  const detection = await agent.detect(context);
  if (!detection.installed) {
    const shouldRepair = await prompts.confirm(
      `${agent.label} is not installed. Install it with ${agent.installCommand.command} ${agent.installCommand.args.join(" ")}?`,
      true
    );
    if (!shouldRepair) {
      throw new Error(`${agent.label} is required to continue.`);
    }
    await agent.repair(context);
  }

  const validation = await agent.validate(context);
  if (!validation.ok) {
    const shouldContinue = await prompts.confirm(
      `${agent.label} is installed but some config files are missing. gcn-toolkit can create them. Continue?`,
      true
    );
    if (!shouldContinue) {
      throw new Error("Installation cancelled before config repair.");
    }
  }

  const selectedAddons = await prompts.selectAddons(
    "Choose addon bundles to install",
    addons.map((addon) => ({
      addon,
      disabled: addon.supportsAgents.includes(agent.id) ? false : "Not supported for this agent."
    }))
  );

  if (selectedAddons.length === 0) {
    throw new Error("Select at least one addon to install.");
  }

  const manifest = await loadManifest(paths.manifestPath);
  const plan = buildInstallPlan(context, agent, selectedAddons, manifest);
  printPlan(plan);

  const shouldApply = await prompts.confirm("Apply these changes?", true);
  if (!shouldApply) {
    throw new Error("Installation cancelled before changes were applied.");
  }

  for (const selection of selectedAddons) {
    const addon = selection.addon;
    const currentManifest = await loadManifest(paths.manifestPath);
    const activeAddonIds = Array.from(new Set([...(currentManifest.agents[agent.id]?.addons ?? []), addon.id]));
    const activeAddons = addons
      .filter((entry) => activeAddonIds.includes(entry.id))
      .map((entry) =>
        entry.id === addon.id ? selection : { addon: entry, selectedOptionIds: entry.options?.map((option) => option.id) ?? [] }
      );
    const contribution = addon.buildContribution(paths, agent.id, selection.selectedOptionIds);

    await addon.install?.(context, selection.selectedOptionIds);

    const applyResult = await agent.applyAddon({
      ...context,
      agent,
      addon,
      selectedOptionIds: selection.selectedOptionIds,
      contribution,
      activeAddons,
      manifest: currentManifest
    });

    registerAddonInstall(currentManifest, agent.id, addon, applyResult);
    await saveManifest(paths.manifestPath, currentManifest);

    const addonVerification = await addon.verify({ ...context, agent, addon }, selection.selectedOptionIds);
    printVerification(`${addon.label}`, addonVerification);
  }

  const finalVerification = await agent.verify({ ...context, agent });
  printVerification(`${agent.label}`, finalVerification);
  console.log(`\nInstalled ${selectedAddons.map((selection) => selection.addon.label).join(", ")} for ${agent.label}.`);
}

async function bootstrapToolkitDirs(paths: ReturnType<typeof resolveToolkitPaths>): Promise<void> {
  await Promise.all([
    ensureDir(paths.rootDir),
    ensureDir(paths.logsDir),
    ensureDir(paths.backupsDir),
    ensureDir(paths.runtimeDir),
    ensureDir(paths.promptsDir),
    ensureDir(paths.pluginsDir),
    ensureDir(paths.dataDir),
    ensureDir(paths.binDir)
  ]);

  if (!(await pathExists(paths.manifestPath))) {
    await saveManifest(paths.manifestPath, {
      version: 1,
      updatedAt: new Date().toISOString(),
      agents: {}
    });
  }
}
