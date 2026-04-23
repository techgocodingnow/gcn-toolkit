const START = "<!-- gcn-toolkit:start -->";
const END = "<!-- gcn-toolkit:end -->";

export function upsertManagedBlock(existing: string, content: string): string {
  const block = `${START}\n${content.trim()}\n${END}`;
  const trimmed = existing.trimEnd();

  const pattern = new RegExp(`${escapeRegExp(START)}[\\s\\S]*?${escapeRegExp(END)}`, "m");
  if (pattern.test(trimmed)) {
    return `${trimmed.replace(pattern, block)}\n`;
  }

  if (!trimmed) {
    return `${block}\n`;
  }

  return `${trimmed}\n\n${block}\n`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
