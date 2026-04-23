import { readJson, writeJson } from "./fs.js";
import type { AgentApplyResult, AddonDefinition, InstallManifest } from "./types.js";

const EMPTY_MANIFEST: InstallManifest = {
  version: 1,
  updatedAt: new Date(0).toISOString(),
  agents: {}
};

export async function loadManifest(manifestPath: string): Promise<InstallManifest> {
  return readJson(manifestPath, EMPTY_MANIFEST);
}

export async function saveManifest(manifestPath: string, manifest: InstallManifest): Promise<void> {
  manifest.updatedAt = new Date().toISOString();
  await writeJson(manifestPath, manifest);
}

export function registerAddonInstall(
  manifest: InstallManifest,
  agentId: keyof InstallManifest["agents"],
  addon: AddonDefinition,
  applyResult: AgentApplyResult
): InstallManifest {
  const current = manifest.agents[agentId] ?? {
    addons: [],
    promptPath: applyResult.promptPath,
    touchedFiles: [],
    plugins: [],
    mcpServers: [],
    lastInstalledAt: new Date().toISOString()
  };

  current.addons = Array.from(new Set([...current.addons, addon.id]));
  current.promptPath = applyResult.promptPath;
  current.touchedFiles = Array.from(new Set([...current.touchedFiles, ...applyResult.touchedFiles]));
  current.plugins = Array.from(new Set([...current.plugins, ...applyResult.pluginIds]));
  current.mcpServers = Array.from(new Set([...current.mcpServers, ...applyResult.mcpServerIds]));
  current.lastInstalledAt = new Date().toISOString();

  manifest.agents[agentId] = current;
  return manifest;
}
