import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import TOML from "@iarna/toml";
import { afterEach, describe, expect, it } from "vitest";

import { claudeAgent } from "../src/agents/claude.js";
import { codexAgent } from "../src/agents/codex.js";
import { addonDefinitions } from "../src/addons/definitions.js";
import { resolveToolkitPaths } from "../src/core/paths.js";
import type { AgentInstallContext, CommandRunner, InstallManifest } from "../src/core/types.js";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map(async (dir) => {
      await import("node:fs/promises").then(({ rm }) => rm(dir, { recursive: true, force: true }));
    })
  );
});

function runner(): CommandRunner {
  return {
    async run() {
      return { stdout: "ok", stderr: "", exitCode: 0 };
    }
  };
}

async function setupTempHome(): Promise<{ homeDir: string; manifest: InstallManifest }> {
  const homeDir = await mkdtemp(path.join(os.tmpdir(), "gcn-toolkit-"));
  tempDirs.push(homeDir);
  return {
    homeDir,
    manifest: { version: 1, updatedAt: new Date(0).toISOString(), agents: {} }
  };
}

describe("agent adapters", () => {
  it("writes claude config, prompt, plugins, and mcp", async () => {
    const { homeDir, manifest } = await setupTempHome();
    const paths = resolveToolkitPaths(homeDir);
    const addon = addonDefinitions["rag-memory"];
    const context: AgentInstallContext = {
      cwd: "/tmp/project",
      runner: runner(),
      paths,
      agent: claudeAgent,
      addon,
      selectedOptionIds: [],
      contribution: addon.buildContribution(paths, "claude-code"),
      activeAddons: [{ addon, selectedOptionIds: [] }],
      manifest
    };

    await claudeAgent.applyAddon(context);

    const settings = JSON.parse(await readFile(path.join(homeDir, ".claude", "settings.json"), "utf8"));
    const state = JSON.parse(await readFile(path.join(homeDir, ".claude.json"), "utf8"));
    const prompt = await readFile(path.join(homeDir, ".claude", "CLAUDE.md"), "utf8");

    expect(settings.enabledPlugins["gcn-toolkit/rag-memory"]).toBe(true);
    expect(state.mcpServers["gcn-rag-memory"].command).toBe("node");
    expect(prompt).toContain("gcn-toolkit managed profile");
  });

  it("writes codex config and keeps installs idempotent", async () => {
    const { homeDir, manifest } = await setupTempHome();
    const paths = resolveToolkitPaths(homeDir);
    const addon = addonDefinitions["hermes-agent"];
    const context: AgentInstallContext = {
      cwd: "/tmp/project",
      runner: runner(),
      paths,
      agent: codexAgent,
      addon,
      selectedOptionIds: [],
      contribution: addon.buildContribution(paths, "codex"),
      activeAddons: [{ addon, selectedOptionIds: [] }],
      manifest
    };

    await codexAgent.applyAddon(context);
    await codexAgent.applyAddon(context);

    const config = TOML.parse(await readFile(path.join(homeDir, ".codex", "config.toml"), "utf8")) as Record<string, any>;
    const prompt = await readFile(path.join(homeDir, ".codex", "AGENTS.md"), "utf8");

    expect(config.plugins["gcn-toolkit/hermes-agent"].enabled).toBe(true);
    expect(config.mcp_servers["gcn-hermes"].command).toBe("node");
    expect(prompt.match(/gcn-toolkit:start/g)?.length).toBe(1);
  });
});
