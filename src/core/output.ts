import pc from "picocolors";

import type { DoctorCheck, InstallPlan, VerificationResult } from "./types.js";
import { getAsciiArtWidth, selectIcon, selectWordmark } from "./ascii-art.js";

export function printWelcome(version: string): void {
  console.log(renderWelcome(version, process.stdout.columns ?? 80));
}

export function printHeader(title: string): void {
  console.log(`\n${pc.bold(pc.cyan(title))}`);
}

export function printDoctorResults(results: DoctorCheck[]): void {
  printHeader("Environment checks");
  for (const result of results) {
    const status =
      result.status === "ok" ? pc.green("OK") : result.status === "warn" ? pc.yellow("WARN") : pc.red("ERROR");
    console.log(`${status} ${result.label}: ${result.message}`);
  }
}

export function printPlan(plan: InstallPlan): void {
  printHeader("Planned changes");
  console.log(`${pc.bold("Agent")}: ${plan.agent}`);
  console.log(`${pc.bold("Addons")}: ${plan.addons.join(", ")}`);
  console.log(`${pc.bold("Config targets")}: ${plan.configTargets.join(", ")}`);
  console.log(`${pc.bold("Files to write")}:`);
  for (const file of plan.filesToWrite) {
    console.log(`  - ${file}`);
  }
  if (plan.pluginIds.length > 0) {
    console.log(`${pc.bold("Plugins")}: ${plan.pluginIds.join(", ")}`);
  }
  if (plan.mcpServerIds.length > 0) {
    console.log(`${pc.bold("MCP servers")}: ${plan.mcpServerIds.join(", ")}`);
  }
  if (plan.commands.length > 0) {
    console.log(`${pc.bold("Commands")}:`);
    for (const command of plan.commands) {
      console.log(`  - ${command}`);
    }
  }
  if (plan.notes.length > 0) {
    console.log(`${pc.bold("Notes")}:`);
    for (const note of plan.notes) {
      console.log(`  - ${note}`);
    }
  }
}

export function printVerification(title: string, result: VerificationResult): void {
  const prefix = result.ok ? pc.green("OK") : pc.red("FAIL");
  console.log(`\n${prefix} ${title}`);
  for (const detail of result.details) {
    console.log(`  - ${detail}`);
  }
}

export function renderWelcome(version: string, terminalWidth: number): string {
  const icon = selectIcon(terminalWidth);
  const wordmark = selectWordmark(terminalWidth);
  const iconWidth = getAsciiArtWidth(icon);
  const wordmarkWidth = getAsciiArtWidth(wordmark);
  const badgeLines = [
    `${pc.bold(pc.white("gcn-toolkit"))} ${pc.dim(`v${version}`)}`,
    `${pc.cyan("Claude Code")} ${pc.dim("•")} ${pc.blue("Codex")} ${pc.dim("•")} ${pc.green("guided install")}`,
    `${pc.dim("Homebrew • prompts • plugins • MCP • rollback-ready")}`
  ];
  const badgeWidth = Math.max(...stripAnsiLines(badgeLines).map((line) => line.length));
  const wideLayout = terminalWidth >= iconWidth + 4 + Math.max(wordmarkWidth, badgeWidth);

  if (!wideLayout) {
    return [
      "",
      pc.cyan(icon),
      pc.cyan(wordmark),
      `${pc.bold("gcn-toolkit")} ${pc.dim(`v${version}`)}`,
      pc.dim("Interactive setup for Claude Code and Codex"),
      pc.dim("Homebrew • prompts • plugins • MCP • rollback-ready")
    ].join("\n");
  }

  const brandLines = wordmark.split("\n");
  const iconLines = icon.split("\n");
  const badgeBox = buildBadgeBox(version, Math.max(wordmarkWidth, badgeWidth + 2));
  const badgeBoxLines = badgeBox.split("\n");
  const rightLines = [...brandLines, "", ...badgeBoxLines];
  const totalLines = Math.max(iconLines.length, rightLines.length);
  const leftPad = iconLines.map((line) => pc.cyan(line.padEnd(iconWidth, " ")));
  const rightPad = rightLines.map((line) => line);
  const output: string[] = [""];

  for (let i = 0; i < totalLines; i += 1) {
    const left = leftPad[i] ?? " ".repeat(iconWidth);
    const right = rightPad[i] ?? "";
    output.push(`${left}    ${i < brandLines.length ? pc.white(right) : right}`);
  }

  output.push(pc.dim("    Agent setup that feels deliberate before it edits anything."));
  return output.join("\n");
}

function buildBadgeBox(version: string, minWidth: number): string {
  const lines = [
    `${pc.bold(pc.white("gcn-toolkit"))} ${pc.dim(`v${version}`)}`,
    `${pc.cyan("Claude Code")} ${pc.dim("•")} ${pc.blue("Codex")}`,
    `${pc.green("Guided")} ${pc.dim("environment doctor + install preview")}`,
    `${pc.magenta("Toolkit bundles")} ${pc.dim("for prompts, plugins, MCP, memory")}`
  ];

  const rawWidths = stripAnsiLines(lines).map((line) => line.length);
  const innerWidth = Math.max(minWidth, ...rawWidths);
  const top = pc.dim(`╭${"─".repeat(innerWidth + 2)}╮`);
  const bottom = pc.dim(`╰${"─".repeat(innerWidth + 2)}╯`);
  const body = lines.map((line, index) => {
    const raw = stripAnsi(line);
    const padding = " ".repeat(innerWidth - raw.length);
    const tinted = index === 0 ? line : pc.dim("") + line;
    return `${pc.dim("│")} ${tinted}${padding} ${pc.dim("│")}`;
  });

  return [top, ...body, bottom].join("\n");
}

function stripAnsiLines(lines: string[]): string[] {
  return lines.map(stripAnsi);
}

function stripAnsi(value: string): string {
  return value.replace(/\x1B\[[0-9;]*m/g, "");
}
