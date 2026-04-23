import readline from "node:readline";

import { checkbox, confirm, select } from "@inquirer/prompts";
import pc from "picocolors";

import type { AddonTreeChoice, Choice, PromptClient, SelectedAddon } from "./types.js";

export class InquirerPromptClient implements PromptClient {
  confirm(message: string, initialValue = true): Promise<boolean> {
    return confirm({ message, default: initialValue });
  }

  select<T>(message: string, choices: Choice<T>[]): Promise<T> {
    return select({
      message,
      choices: choices.map((choice) => ({
        value: choice.value,
        name: choice.name,
        description: choice.description,
        disabled: choice.disabled ?? false
      }))
    });
  }

  checkbox<T>(message: string, choices: Choice<T>[]): Promise<T[]> {
    return checkbox({
      message,
      choices: choices.map((choice) => ({
        value: choice.value,
        name: choice.name,
        description: choice.description,
        disabled: choice.disabled ?? false
      }))
    });
  }

  async selectAddons(message: string, addons: AddonTreeChoice[]): Promise<SelectedAddon[]> {
    if (!process.stdin.isTTY || !process.stdout.isTTY) {
      return this.selectAddonsFallback(message, addons);
    }

    return new Promise<SelectedAddon[]>((resolve, reject) => {
      const selectedAddons = new Set<string>();
      const expandedAddons = new Set<string>();
      const selectedOptions = new Map<string, Set<string>>();
      let cursorIndex = 0;
      let lastRenderLineCount = 0;
      let errorMessage = "";

      const stdin = process.stdin;
      const stdout = process.stdout;

      const visibleRows = () => {
        const rows: Array<
          | { type: "addon"; addonChoice: AddonTreeChoice }
          | { type: "option"; addonChoice: AddonTreeChoice; optionId: string; optionLabel: string; optionDescription: string }
        > = [];

        for (const addonChoice of addons) {
          rows.push({ type: "addon", addonChoice });
          if (expandedAddons.has(addonChoice.addon.id) && addonChoice.addon.options) {
            for (const option of addonChoice.addon.options) {
              rows.push({
                type: "option",
                addonChoice,
                optionId: option.id,
                optionLabel: option.label,
                optionDescription: option.description
              });
            }
          }
        }

        return rows;
      };

      const validate = (): string | null => {
        if (selectedAddons.size === 0) {
          return "Select at least one addon.";
        }

        for (const addonChoice of addons) {
          if (!selectedAddons.has(addonChoice.addon.id)) {
            continue;
          }

          if (addonChoice.addon.options && addonChoice.addon.options.length > 0) {
            const count = selectedOptions.get(addonChoice.addon.id)?.size ?? 0;
            if (count === 0) {
              return `${addonChoice.addon.label} needs at least one child option. Press > to expand it.`;
            }
          }
        }

        return null;
      };

      const clearRender = () => {
        if (lastRenderLineCount === 0) {
          return;
        }

        readline.moveCursor(stdout, 0, -lastRenderLineCount);
        readline.clearScreenDown(stdout);
      };

      const render = () => {
        const rows = visibleRows();
        const currentRow = rows[cursorIndex];
        const instructions = pc.dim("space select  > expand  < collapse  ↑↓ move  enter confirm");
        const lines = ["", pc.bold(pc.cyan(message)), instructions, ""];

        for (let index = 0; index < rows.length; index += 1) {
          const row = rows[index];
          const active = index === cursorIndex;
          const pointer = active ? pc.cyan("›") : " ";

          if (row.type === "addon") {
            const disabled = row.addonChoice.disabled;
            const isSelected = selectedAddons.has(row.addonChoice.addon.id);
            const isExpanded = expandedAddons.has(row.addonChoice.addon.id);
            const hasChildren = (row.addonChoice.addon.options?.length ?? 0) > 0;
            const chevron = hasChildren ? (isExpanded ? "▾" : "▸") : " ";
            const checkbox = isSelected ? pc.green("[x]") : "[ ]";
            const label = disabled ? pc.dim(row.addonChoice.addon.label) : row.addonChoice.addon.label;
            const suffix =
              typeof disabled === "string" ? pc.dim(` (${disabled})`) : hasChildren ? pc.dim("  > show options") : "";

            lines.push(`${pointer} ${checkbox} ${chevron} ${label}${suffix}`);
          } else {
            const parentSelected = selectedAddons.has(row.addonChoice.addon.id);
            const optionSet = selectedOptions.get(row.addonChoice.addon.id) ?? new Set<string>();
            const checked = parentSelected && optionSet.has(row.optionId);
            const checkbox = checked ? pc.green("[x]") : "[ ]";
            lines.push(`${pointer}   ${checkbox} ${row.optionLabel}`);
          }
        }

        lines.push("");
        if (errorMessage) {
          lines.push(pc.red(errorMessage));
        } else if (currentRow?.type === "addon") {
          lines.push(pc.dim(currentRow.addonChoice.addon.description));
        } else if (currentRow?.type === "option") {
          lines.push(pc.dim(currentRow.optionDescription));
        }

        clearRender();
        stdout.write(lines.join("\n"));
        lastRenderLineCount = lines.length;
      };

      const finish = (result: SelectedAddon[]) => {
        stdin.off("keypress", onKeypress);
        if (stdin.isTTY) {
          stdin.setRawMode(false);
        }
        stdin.pause();
        stdout.write("\n");
        resolve(result);
      };

      const abort = () => {
        stdin.off("keypress", onKeypress);
        if (stdin.isTTY) {
          stdin.setRawMode(false);
        }
        stdin.pause();
        stdout.write("\n");
        reject(new Error("Addon selection cancelled."));
      };

      const onKeypress = (_str: string, key: readline.Key) => {
        const rows = visibleRows();
        const currentRow = rows[cursorIndex];

        if (key.name === "up") {
          cursorIndex = cursorIndex > 0 ? cursorIndex - 1 : rows.length - 1;
          errorMessage = "";
          render();
          return;
        }

        if (key.name === "down") {
          cursorIndex = cursorIndex < rows.length - 1 ? cursorIndex + 1 : 0;
          errorMessage = "";
          render();
          return;
        }

        if (key.name === "right" || _str === ">") {
          if (currentRow?.type === "addon" && currentRow.addonChoice.addon.options?.length) {
            expandedAddons.add(currentRow.addonChoice.addon.id);
            errorMessage = "";
            render();
          }
          return;
        }

        if (key.name === "left" || _str === "<") {
          if (currentRow?.type === "addon") {
            expandedAddons.delete(currentRow.addonChoice.addon.id);
          } else if (currentRow?.type === "option") {
            expandedAddons.delete(currentRow.addonChoice.addon.id);
            const parentIndex = visibleRows().findIndex(
              (row) => row.type === "addon" && row.addonChoice.addon.id === currentRow.addonChoice.addon.id
            );
            cursorIndex = parentIndex >= 0 ? parentIndex : 0;
          }
          errorMessage = "";
          render();
          return;
        }

        if (key.name === "space") {
          if (!currentRow) {
            return;
          }

          if (currentRow.type === "addon") {
            if (currentRow.addonChoice.disabled) {
              return;
            }

            if (selectedAddons.has(currentRow.addonChoice.addon.id)) {
              selectedAddons.delete(currentRow.addonChoice.addon.id);
            } else {
              selectedAddons.add(currentRow.addonChoice.addon.id);
            }
          } else {
            selectedAddons.add(currentRow.addonChoice.addon.id);
            const optionSet = selectedOptions.get(currentRow.addonChoice.addon.id) ?? new Set<string>();
            if (optionSet.has(currentRow.optionId)) {
              optionSet.delete(currentRow.optionId);
            } else {
              optionSet.add(currentRow.optionId);
            }
            selectedOptions.set(currentRow.addonChoice.addon.id, optionSet);
          }

          errorMessage = "";
          render();
          return;
        }

        if (key.name === "return") {
          const validationError = validate();
          if (validationError) {
            errorMessage = validationError;
            render();
            return;
          }

          const result = addons
            .filter((addonChoice) => selectedAddons.has(addonChoice.addon.id))
            .map((addonChoice) => ({
              addon: addonChoice.addon,
              selectedOptionIds: Array.from(selectedOptions.get(addonChoice.addon.id) ?? [])
            }));
          finish(result);
          return;
        }

        if ((key.ctrl && key.name === "c") || key.name === "escape") {
          abort();
        }
      };

      readline.emitKeypressEvents(stdin);
      if (stdin.isTTY) {
        stdin.setRawMode(true);
      }
      stdin.resume();
      stdin.on("keypress", onKeypress);
      render();
    });
  }

  private async selectAddonsFallback(message: string, addons: AddonTreeChoice[]): Promise<SelectedAddon[]> {
    const selectedAddonIds = await this.checkbox(
      message,
      addons.map((addonChoice) => ({
        value: addonChoice.addon.id,
        name: addonChoice.addon.label,
        description: addonChoice.addon.description,
        disabled: addonChoice.disabled ?? false
      }))
    );

    const result: SelectedAddon[] = [];
    for (const addonChoice of addons.filter((entry) => selectedAddonIds.includes(entry.addon.id))) {
      let selectedOptionIds: string[] = [];
      if (addonChoice.addon.options && addonChoice.addon.options.length > 0) {
        selectedOptionIds = await this.checkbox(
          `Choose ${addonChoice.addon.label} options`,
          addonChoice.addon.options.map((option) => ({
            value: option.id,
            name: option.label,
            description: option.description
          }))
        );
      }

      result.push({
        addon: addonChoice.addon,
        selectedOptionIds
      });
    }

    return result;
  }
}
