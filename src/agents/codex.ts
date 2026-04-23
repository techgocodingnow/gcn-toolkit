import path from "node:path";

import TOML from "@iarna/toml";

import { ensureDir, pathExists, readText, writeText } from "../core/fs.js";
import { upsertManagedBlock } from "../core/managed-block.js";
import { renderManagedPrompt } from "../core/render-managed-prompt.js";
import { FileTransaction } from "../core/transaction.js";
import type { AgentDefinition, AgentInstallContext, AgentValidation, VerificationContext } from "../core/types.js";

const CONFIG_PATH = (home: string) => path.join(home, ".codex", "config.toml");
const PROMPT_PATH = (home: string) => path.join(home, ".codex", "AGENTS.md");

export const codexAgent: AgentDefinition = {
  id: "codex",
  label: "Codex",
  installCommand: {
    command: "npm",
    args: ["install", "-g", "@openai/codex"]
  },
  async detect({ paths, runner }) {
    const command = await runner.run("codex", ["--version"]);
    return {
      installed: command.exitCode === 0,
      commandAvailable: command.exitCode === 0,
      configPaths: [CONFIG_PATH(paths.homeDir), PROMPT_PATH(paths.homeDir)],
      warnings: command.exitCode === 0 ? [] : ["Codex CLI is not installed yet."]
    };
  },
  async validate(context) {
    return validateCodex(context.paths.homeDir);
  },
  async repair({ runner }) {
    const install = await runner.run("npm", ["install", "-g", "@openai/codex"]);
    if (install.exitCode !== 0) {
      throw new Error(install.stderr || "Failed to install Codex.");
    }
  },
  async applyAddon(context: AgentInstallContext) {
    const transaction = new FileTransaction(path.join(context.paths.backupsDir, "codex"));
    const configPath = CONFIG_PATH(context.paths.homeDir);
    const promptPath = PROMPT_PATH(context.paths.homeDir);

    await transaction.backup(configPath);
    await transaction.backup(promptPath);

    try {
      for (const asset of context.contribution.assets) {
        const targetPath = path.join(context.paths.rootDir, asset.relativePath);
        await transaction.backup(targetPath);
        await writeText(targetPath, asset.content, asset.executable);
      }

      await ensureDir(path.dirname(configPath));
      const existingConfig = await readText(configPath, "");
      const parsed = existingConfig.trim() ? (TOML.parse(existingConfig) as Record<string, any>) : {};
      parsed.mcp_servers ??= {};
      parsed.plugins ??= {};
      for (const selection of context.activeAddons) {
        const contribution = selection.addon.buildContribution(context.paths, context.agent.id, selection.selectedOptionIds);
        for (const [serverId, config] of Object.entries(contribution.mcpServers)) {
          parsed.mcp_servers[serverId] = {
            command: config.command,
            args: config.args ?? []
          };
        }
        for (const plugin of contribution.plugins) {
          parsed.plugins[plugin.id] = { enabled: true };
        }
      }

      await writeText(configPath, TOML.stringify(parsed));

      const existingPrompt = await readText(promptPath, "");
      const nextPrompt = upsertManagedBlock(existingPrompt, renderManagedPrompt(context.agent, context.activeAddons, context.paths));
      await writeText(promptPath, nextPrompt);

      return {
        touchedFiles: [configPath, promptPath, ...context.contribution.assets.map((asset) => path.join(context.paths.rootDir, asset.relativePath))],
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
    const validation = await validateCodex(context.paths.homeDir);
    return {
      ok: validation.ok,
      details: validation.warnings.length > 0 ? validation.warnings : ["Codex configuration looks ready."]
    };
  }
};

async function validateCodex(homeDir: string): Promise<AgentValidation> {
  const checks = [
    { label: "config.toml", path: CONFIG_PATH(homeDir) },
    { label: "AGENTS.md", path: PROMPT_PATH(homeDir) }
  ];

  const missing: string[] = [];
  for (const check of checks) {
    if (!(await pathExists(check.path))) {
      missing.push(`${check.label} is missing at ${check.path}`);
    }
  }

  return {
    ok: missing.length === 0,
    warnings: missing.length === 0 ? ["Codex config files are present."] : missing
  };
}
