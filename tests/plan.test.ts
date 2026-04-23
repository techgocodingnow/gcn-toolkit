import { describe, expect, it } from "vitest";

import { buildInstallPlan } from "../src/core/plan.js";
import { resolveToolkitPaths } from "../src/core/paths.js";
import { addonDefinitions } from "../src/addons/definitions.js";
import { codexAgent } from "../src/agents/codex.js";

describe("buildInstallPlan", () => {
  it("includes addon assets, plugins, and mcp servers", () => {
    const plan = buildInstallPlan(
      {
        cwd: "/tmp/project",
        runner: { run: async () => ({ stdout: "", stderr: "", exitCode: 0 }) },
        paths: resolveToolkitPaths("/tmp/home")
      },
      codexAgent,
      [
        { addon: addonDefinitions["rag-memory"], selectedOptionIds: [] },
        { addon: addonDefinitions["hermes-agent"], selectedOptionIds: [] }
      ],
      { version: 1, updatedAt: new Date(0).toISOString(), agents: {} }
    );

    expect(plan.filesToWrite.some((file) => file.includes("rag-memory-server.mjs"))).toBe(true);
    expect(plan.pluginIds).toContain("gcn-toolkit/rag-memory");
    expect(plan.mcpServerIds).toContain("gcn-rag-memory");
    expect(plan.commands[0]).toContain("@openai/codex");
  });

  it("includes optimize-token-reduction install commands such as RTK", () => {
    const plan = buildInstallPlan(
      {
        cwd: "/tmp/project",
        runner: { run: async () => ({ stdout: "", stderr: "", exitCode: 0 }) },
        paths: resolveToolkitPaths("/tmp/home")
      },
      codexAgent,
      [{ addon: addonDefinitions["optimize-token-reduction"], selectedOptionIds: ["rtk-cli-proxy"] }],
      { version: 1, updatedAt: new Date(0).toISOString(), agents: {} }
    );

    expect(plan.commands).toContain("brew install rtk");
    expect(plan.pluginIds).toContain("gcn-toolkit/optimize-token-reduction");
    expect(plan.notes.some((note) => note.includes("RTK CLI Proxy"))).toBe(true);
  });
});
