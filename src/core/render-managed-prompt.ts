import path from "node:path";

import type { AgentDefinition, SelectedAddon, ToolkitPaths } from "./types.js";

export function renderManagedPrompt(agent: AgentDefinition, addons: SelectedAddon[], paths: ToolkitPaths): string {
  const lines = [
    "# gcn-toolkit managed profile",
    "",
    `Target agent: ${agent.label}`,
    `Toolkit home: ${paths.rootDir}`,
    "",
    "Use the following toolkit addons when relevant:"
  ];

  for (const selection of addons) {
    const contribution = selection.addon.buildContribution(paths, agent.id, selection.selectedOptionIds);
    const optionLabels = selection.selectedOptionIds.map((optionId) =>
      selection.addon.options?.find((option) => option.id === optionId)?.label ?? optionId
    );
    const suffix = optionLabels.length > 0 ? ` [${optionLabels.join(", ")}]` : "";
    lines.push(`- ${selection.addon.label}${suffix}: ${contribution.promptFragment}`);
  }

  lines.push("");
  lines.push("Toolkit assets:");
  lines.push(`- Prompts: ${paths.promptsDir}`);
  lines.push(`- Runtime scripts: ${paths.runtimeDir}`);
  lines.push(`- Plugins: ${paths.pluginsDir}`);
  lines.push(`- Data: ${paths.dataDir}`);
  lines.push(`- Bin: ${path.join(paths.binDir)}`);

  return `${lines.join("\n")}\n`;
}
