import { describe, expect, it, vi } from "vitest";

import { addonDefinitions } from "../src/addons/definitions.js";
import { resolveToolkitPaths } from "../src/core/paths.js";
import type { CommandRunner, RuntimeContext } from "../src/core/types.js";

describe("optimize-token-reduction addon", () => {
  const selectedOptionIds = ["rtk-cli-proxy"];

  it("skips brew install when rtk already exists", async () => {
    const calls: Array<{ command: string; args: string[] }> = [];
    const runner: CommandRunner = {
      async run(command, args = []) {
        calls.push({ command, args });
        return { stdout: "rtk 0.28.2", stderr: "", exitCode: 0 };
      }
    };

    const context: RuntimeContext = {
      cwd: "/tmp/project",
      runner,
      paths: resolveToolkitPaths("/tmp/home")
    };

    await addonDefinitions["optimize-token-reduction"].install?.(context, selectedOptionIds);

    expect(calls).toEqual([{ command: "rtk", args: ["--version"] }]);
  });

  it("uses brew install rtk when missing", async () => {
    const run = vi
      .fn<CommandRunner["run"]>()
      .mockResolvedValueOnce({ stdout: "", stderr: "missing", exitCode: 1 })
      .mockResolvedValueOnce({ stdout: "", stderr: "", exitCode: 0 });

    const context: RuntimeContext = {
      cwd: "/tmp/project",
      runner: { run },
      paths: resolveToolkitPaths("/tmp/home")
    };

    await addonDefinitions["optimize-token-reduction"].install?.(context, selectedOptionIds);

    expect(run).toHaveBeenNthCalledWith(1, "rtk", ["--version"]);
    expect(run).toHaveBeenNthCalledWith(2, "brew", ["install", "rtk"]);
  });
});
