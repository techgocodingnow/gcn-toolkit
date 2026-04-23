import path from "node:path";

import type { AgentDefinition, InstallManifest, InstallPlan, RuntimeContext, SelectedAddon } from "./types.js";

export function buildInstallPlan(
  context: RuntimeContext,
  agent: AgentDefinition,
  addons: SelectedAddon[],
  manifest: InstallManifest
): InstallPlan {
  const contributions = addons.map((selection) =>
    selection.addon.buildContribution(context.paths, agent.id, selection.selectedOptionIds)
  );
  const priorAddons = manifest.agents[agent.id]?.addons ?? [];

  return {
    agent: agent.id,
    addons: addons.map((selection) => selection.addon.id),
    configTargets: agent.id === "claude-code"
      ? [
          path.join(context.paths.homeDir, ".claude", "settings.json"),
          path.join(context.paths.homeDir, ".claude.json"),
          path.join(context.paths.homeDir, ".claude", "CLAUDE.md")
        ]
      : [
          path.join(context.paths.homeDir, ".codex", "config.toml"),
          path.join(context.paths.homeDir, ".codex", "AGENTS.md")
        ],
    filesToWrite: contributions.flatMap((contribution) =>
      contribution.assets.map((asset) => path.join(context.paths.rootDir, asset.relativePath))
    ),
    pluginIds: contributions.flatMap((contribution) => contribution.plugins.map((plugin) => plugin.id)),
    mcpServerIds: contributions.flatMap((contribution) => Object.keys(contribution.mcpServers)),
    commands: [
      ...(priorAddons.length === 0 ? [`${agent.installCommand.command} ${agent.installCommand.args.join(" ")}`] : []),
      ...addons.flatMap((selection) => selection.addon.planCommands?.(context, selection.selectedOptionIds) ?? [])
    ],
    notes: [
      ...addons.flatMap((selection) => {
        if (selection.selectedOptionIds.length === 0) {
          return [];
        }

        const labels = selection.selectedOptionIds.map((optionId) =>
          selection.addon.options?.find((option) => option.id === optionId)?.label ?? optionId
        );
        return [`${selection.addon.label} options: ${labels.join(", ")}`];
      }),
      ...contributions.flatMap((contribution) => contribution.notes)
    ]
  };
}
