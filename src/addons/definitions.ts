import path from "node:path";

import type { AddonDefinition, AddonId, AgentId, RuntimeContext, ToolkitPaths } from "../core/types.js";

function pluginAsset(id: string, name: string, description: string) {
  return JSON.stringify(
    {
      name,
      id,
      description
    },
    null,
    2
  );
}

function ragMemoryServer(paths: ToolkitPaths): string {
  const memoryDir = path.join(paths.dataDir, "rag-memory");
  return `#!/usr/bin/env node
import { readdir, readFile, mkdir } from "node:fs/promises";
import path from "node:path";

const memoryDir = ${JSON.stringify(memoryDir)};
await mkdir(memoryDir, { recursive: true });

function send(message) {
  process.stdout.write(JSON.stringify(message) + "\\n");
}

async function searchMemory(query) {
  const entries = await readdir(memoryDir, { withFileTypes: true });
  const hits = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith(".md")) continue;
    const filePath = path.join(memoryDir, entry.name);
    const content = await readFile(filePath, "utf8");
    if (content.toLowerCase().includes(String(query).toLowerCase())) {
      hits.push({ file: entry.name, preview: content.slice(0, 400) });
    }
  }
  return hits;
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", async (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    if (!line.trim()) continue;
    const message = JSON.parse(line);
    if (message.method === "initialize") {
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "gcn-rag-memory", version: "0.1.0" }
        }
      });
      continue;
    }
    if (message.method === "tools/list") {
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          tools: [
            {
              name: "search_memory",
              description: "Search toolkit-managed markdown memories.",
              inputSchema: {
                type: "object",
                properties: { query: { type: "string" } },
                required: ["query"]
              }
            }
          ]
        }
      });
      continue;
    }
    if (message.method === "tools/call") {
      const query = message.params?.arguments?.query ?? "";
      const hits = await searchMemory(query);
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          content: [
            {
              type: "text",
              text: hits.length === 0 ? "No memory hits." : hits.map((hit) => \`\${hit.file}: \${hit.preview}\`).join("\\n\\n")
            }
          ]
        }
      });
    }
  }
});
`;
}

function hermesServer(): string {
  return `#!/usr/bin/env node
function send(message) {
  process.stdout.write(JSON.stringify(message) + "\\n");
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\\n");
  buffer = lines.pop() ?? "";
  for (const line of lines) {
    if (!line.trim()) continue;
    const message = JSON.parse(line);
    if (message.method === "initialize") {
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          protocolVersion: "2024-11-05",
          capabilities: { tools: {} },
          serverInfo: { name: "gcn-hermes", version: "0.1.0" }
        }
      });
      continue;
    }
    if (message.method === "tools/list") {
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          tools: [
            {
              name: "hermes_brief",
              description: "Return a short execution brief for a task.",
              inputSchema: {
                type: "object",
                properties: { task: { type: "string" } },
                required: ["task"]
              }
            }
          ]
        }
      });
      continue;
    }
    if (message.method === "tools/call") {
      const task = message.params?.arguments?.task ?? "Unknown task";
      send({
        jsonrpc: "2.0",
        id: message.id,
        result: {
          content: [
            {
              type: "text",
              text: \`Hermes brief\\n- Goal: \${task}\\n- Prefer short plans, explicit risks, and next actions.\\n- Report blockers immediately.\`
            }
          ]
        }
      });
    }
  }
});
`;
}

function tokenHelper(): string {
  return `#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "Usage: gcn-token-hint <command> [args...]"
  exit 1
fi

"$@" | awk 'NR<=120 { print } NR==121 { print "... output truncated by gcn-toolkit ..." }'
`;
}

function sharedPlugin(id: string, label: string, description: string) {
  return {
    id,
    name: label,
    description
  };
}

async function commandAvailable(context: RuntimeContext, command: string): Promise<boolean> {
  const result = await context.runner.run(command, ["--version"]);
  return result.exitCode === 0;
}

export const addonDefinitions: Record<AddonId, AddonDefinition> = {
  "optimize-token-reduction": {
    id: "optimize-token-reduction",
    label: "Token Reduction",
    description: "Choose token-saving tools and shell optimizations for lower-output workflows.",
    supportsAgents: ["claude-code", "codex"],
    options: [
      {
        id: "rtk-cli-proxy",
        label: "RTK CLI Proxy",
        description: "Install RTK via Homebrew and teach the agent to prefer `rtk <command>` for noisy shell output."
      }
    ],
    buildContribution(paths: ToolkitPaths, _agentId: AgentId, selectedOptionIds: string[] = []) {
      const hasRtk = selectedOptionIds.includes("rtk-cli-proxy");
      return {
        promptFragment:
          hasRtk
            ? "Prefer concise output, summarize long logs before quoting them, and use the installed RTK CLI proxy or gcn token helper for noisy shell commands when practical. Prefer `rtk <command>` for reads, searches, tests, and long command output when it preserves intent."
            : "Prefer concise output and summarize long logs before quoting them.",
        assets: [
          {
            relativePath: "bin/gcn-token-hint",
            content: tokenHelper(),
            executable: true
          },
          {
            relativePath: "plugins/optimize-token-reduction/plugin.json",
            content: pluginAsset(
              "gcn-toolkit/optimize-token-reduction",
              "GCN Token Reduction",
              "Toolkit-managed token reduction profile."
            )
          }
        ],
        plugins: [
          sharedPlugin(
            "gcn-toolkit/optimize-token-reduction",
            "GCN Token Reduction",
            "Toolkit-managed token reduction profile."
          )
        ],
        mcpServers: {},
        notes: [
          "Adds a helper binary at ~/.gcn-toolkit/bin/gcn-token-hint.",
          ...(hasRtk ? ["Installs RTK via Homebrew if `rtk` is not already available.", "Official RTK repo: https://github.com/rtk-ai/rtk"] : [])
        ]
      };
    },
    planCommands(_context: RuntimeContext, selectedOptionIds: string[] = []) {
      return selectedOptionIds.includes("rtk-cli-proxy") ? ["brew install rtk", "rtk --version"] : [];
    },
    async install(context: RuntimeContext, selectedOptionIds: string[] = []) {
      if (!selectedOptionIds.includes("rtk-cli-proxy")) {
        return;
      }

      if (await commandAvailable(context, "rtk")) {
        return;
      }

      const install = await context.runner.run("brew", ["install", "rtk"]);
      if (install.exitCode !== 0) {
        throw new Error(install.stderr || "Failed to install RTK via Homebrew.");
      }
    },
    async verify({ paths, runner }, selectedOptionIds: string[] = []) {
      const details = [`Token helper expected at ${path.join(paths.binDir, "gcn-token-hint")}.`];
      if (!selectedOptionIds.includes("rtk-cli-proxy")) {
        return {
          ok: true,
          details
        };
      }

      const version = await runner.run("rtk", ["--version"]);
      if (version.exitCode !== 0) {
        details.push("RTK is not available on PATH yet.");
        return {
          ok: false,
          details
        };
      }

      details.push(version.stdout || "RTK installed.");
      return {
        ok: true,
        details
      };
    }
  },
  "rag-memory": {
    id: "rag-memory",
    label: "RAG Memory",
    description: "Install a local memory MCP server and persistent memory workspace.",
    supportsAgents: ["claude-code", "codex"],
    buildContribution(paths: ToolkitPaths, _agentId: AgentId) {
      return {
        promptFragment:
          "Use the gcn-rag-memory MCP server to search toolkit-managed markdown memories before asking the user to repeat durable context.",
        assets: [
          {
            relativePath: "runtime/rag-memory-server.mjs",
            content: ragMemoryServer(paths),
            executable: true
          },
          {
            relativePath: "data/rag-memory/README.md",
            content: "# GCN RAG Memory\n\nStore durable memory notes here as markdown files.\n"
          },
          {
            relativePath: "plugins/rag-memory/plugin.json",
            content: pluginAsset("gcn-toolkit/rag-memory", "GCN RAG Memory", "Toolkit-managed local memory bundle.")
          }
        ],
        plugins: [
          sharedPlugin("gcn-toolkit/rag-memory", "GCN RAG Memory", "Toolkit-managed local memory bundle.")
        ],
        mcpServers: {
          "gcn-rag-memory": {
            type: "stdio",
            command: "node",
            args: [path.join(paths.runtimeDir, "rag-memory-server.mjs")],
            env: {
              GCN_TOOLKIT_HOME: paths.rootDir
            }
          }
        },
        notes: ["Creates ~/.gcn-toolkit/data/rag-memory for markdown-based memory notes."]
      };
    },
    async verify({ paths }) {
      return {
        ok: true,
        details: [`RAG memory server expected at ${path.join(paths.runtimeDir, "rag-memory-server.mjs")}.`]
      };
    }
  },
  "hermes-agent": {
    id: "hermes-agent",
    label: "Hermes Agent",
    description: "Install a Hermes planning profile with a local helper MCP server.",
    supportsAgents: ["claude-code", "codex"],
    buildContribution(paths: ToolkitPaths, _agentId: AgentId) {
      return {
        promptFragment:
          "Adopt the Hermes operating style: brief plans, explicit risk calls, and decisive next actions with minimal filler.",
        assets: [
          {
            relativePath: "runtime/hermes-server.mjs",
            content: hermesServer(),
            executable: true
          },
          {
            relativePath: "plugins/hermes-agent/plugin.json",
            content: pluginAsset("gcn-toolkit/hermes-agent", "GCN Hermes", "Toolkit-managed Hermes execution profile.")
          }
        ],
        plugins: [
          sharedPlugin("gcn-toolkit/hermes-agent", "GCN Hermes", "Toolkit-managed Hermes execution profile.")
        ],
        mcpServers: {
          "gcn-hermes": {
            type: "stdio",
            command: "node",
            args: [path.join(paths.runtimeDir, "hermes-server.mjs")],
            env: {
              GCN_TOOLKIT_HOME: paths.rootDir
            }
          }
        },
        notes: ["Adds a local Hermes MCP helper for short execution briefs."]
      };
    },
    async verify({ paths }) {
      return {
        ok: true,
        details: [`Hermes helper server expected at ${path.join(paths.runtimeDir, "hermes-server.mjs")}.`]
      };
    }
  }
};
