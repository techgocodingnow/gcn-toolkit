import path from "node:path";

import { upsertManagedBlock } from "../core/managed-block.js";
import { ensureDir, pathExists, readJson, readText, writeJson, writeText } from "../core/fs.js";
import { FileTransaction } from "../core/transaction.js";
import { renderManagedPrompt } from "../core/render-managed-prompt.js";
import type { AgentDefinition, AgentInstallContext, AgentValidation, VerificationContext } from "../core/types.js";

const SETTINGS_PATH = (home: string) => path.join(home, ".claude", "settings.json");
const STATE_PATH = (home: string) => path.join(home, ".claude.json");
const PROMPT_PATH = (home: string) => path.join(home, ".claude", "CLAUDE.md");

interface ClaudeSettings {
  hooks: Record<string, unknown>;
  enabledPlugins: Record<string, boolean>;
  extraKnownMarketplaces: Record<string, unknown>;
}

interface ClaudeState {
  mcpServers: Record<
    string,
    {
      type: string;
      command?: string;
      args?: string[];
      env?: Record<string, string>;
    }
  >;
}

export const claudeAgent: AgentDefinition = {
  id: "claude-code",
  label: "Claude Code",
  installCommand: {
    command: "npm",
    args: ["install", "-g", "@anthropic-ai/claude-code"]
  },
  async detect({ paths, runner }) {
    const command = await runner.run("claude", ["--version"]);
    const settingsPath = SETTINGS_PATH(paths.homeDir);
    const statePath = STATE_PATH(paths.homeDir);
    return {
      installed: command.exitCode === 0,
      commandAvailable: command.exitCode === 0,
      configPaths: [settingsPath, statePath, PROMPT_PATH(paths.homeDir)],
      warnings: command.exitCode === 0 ? [] : ["Claude CLI is not installed yet."]
    };
  },
  async validate(context) {
    return validateClaude(context.paths.homeDir);
  },
  async repair({ runner }) {
    const install = await runner.run("npm", ["install", "-g", "@anthropic-ai/claude-code"]);
    if (install.exitCode !== 0) {
      throw new Error(install.stderr || "Failed to install Claude Code.");
    }
  },
  async applyAddon(context: AgentInstallContext) {
    const transaction = new FileTransaction(path.join(context.paths.backupsDir, "claude-code"));
    const home = context.paths.homeDir;
    const settingsPath = SETTINGS_PATH(home);
    const statePath = STATE_PATH(home);
    const promptPath = PROMPT_PATH(home);

    await transaction.backup(settingsPath);
    await transaction.backup(statePath);
    await transaction.backup(promptPath);

    try {
      for (const asset of context.contribution.assets) {
        const targetPath = path.join(context.paths.rootDir, asset.relativePath);
        await transaction.backup(targetPath);
        await writeText(targetPath, asset.content, asset.executable);
      }

      await ensureDir(path.dirname(settingsPath));
      const settings = await readJson<ClaudeSettings>(settingsPath, {
        hooks: {},
        enabledPlugins: {},
        extraKnownMarketplaces: {}
      });
      for (const plugin of context.activeAddons.flatMap((selection) =>
        selection.addon.buildContribution(context.paths, context.agent.id, selection.selectedOptionIds).plugins
      )) {
        settings.enabledPlugins[plugin.id] = true;
      }
      await writeJson(settingsPath, settings);

      const state = await readJson<ClaudeState>(statePath, { mcpServers: {} });
      for (const selection of context.activeAddons) {
        const contribution = selection.addon.buildContribution(context.paths, context.agent.id, selection.selectedOptionIds);
        for (const [serverId, config] of Object.entries(contribution.mcpServers)) {
          state.mcpServers[serverId] = {
            type: config.type ?? "stdio",
            command: config.command,
            args: config.args ?? [],
            env: config.env ?? {}
          };
        }
      }
      await writeJson(statePath, state);

      const existingPrompt = await readText(promptPath, "");
      const nextPrompt = upsertManagedBlock(existingPrompt, renderManagedPrompt(context.agent, context.activeAddons, context.paths));
      await writeText(promptPath, nextPrompt);

      return {
        touchedFiles: [settingsPath, statePath, promptPath, ...context.contribution.assets.map((asset) => path.join(context.paths.rootDir, asset.relativePath))],
        promptPath,
        pluginIds: context.contribution.plugins.map((plugin) => plugin.id),
        mcpServerIds: Object.keys(context.contribution.mcpServers)
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  },
  async verify(context: VerificationContext) {
    const validation = await validateClaude(context.paths.homeDir);
    return {
      ok: validation.ok,
      details: validation.warnings.length > 0 ? validation.warnings : ["Claude configuration looks ready."]
    };
  }
};

async function validateClaude(homeDir: string): Promise<AgentValidation> {
  const checks = [
    { label: "settings.json", path: SETTINGS_PATH(homeDir) },
    { label: ".claude.json", path: STATE_PATH(homeDir) },
    { label: "CLAUDE.md", path: PROMPT_PATH(homeDir) }
  ];

  const missing: string[] = [];
  for (const check of checks) {
    if (!(await pathExists(check.path))) {
      missing.push(`${check.label} is missing at ${check.path}`);
    }
  }

  return {
    ok: missing.length === 0,
    warnings: missing.length === 0 ? ["Claude config files are present."] : missing
  };
}
