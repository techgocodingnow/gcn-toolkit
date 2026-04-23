import { execa } from "execa";

import type { CommandResult, CommandRunner, RunOptions } from "./types.js";

export class ExecaCommandRunner implements CommandRunner {
  async run(command: string, args: string[] = [], options: RunOptions = {}): Promise<CommandResult> {
    const subprocess = await execa(command, args, {
      cwd: options.cwd,
      env: options.env,
      input: options.input,
      reject: options.reject ?? false
    });

    return {
      stdout: subprocess.stdout,
      stderr: subprocess.stderr,
      exitCode: subprocess.exitCode ?? 0
    };
  }
}
