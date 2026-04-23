import { describe, expect, it } from "vitest";

import { renderWelcome } from "../src/core/output.js";

describe("renderWelcome", () => {
  it("renders a wide composed layout", () => {
    const output = renderWelcome("0.1.0", 140);
    expect(output).toContain("gcn-toolkit");
    expect(output).toContain("Claude Code");
    expect(output).toContain("╭");
  });

  it("renders a compact stacked layout on narrow terminals", () => {
    const output = renderWelcome("0.1.0", 40);
    expect(output).toContain("Interactive setup for Claude Code and Codex");
    expect(output).not.toContain("╭");
  });
});
