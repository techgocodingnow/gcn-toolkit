import { describe, expect, it } from "vitest";

import { upsertManagedBlock } from "../src/core/managed-block.js";

describe("upsertManagedBlock", () => {
  it("adds a managed block to an empty file", () => {
    expect(upsertManagedBlock("", "hello")).toContain("hello");
  });

  it("replaces an existing managed block", () => {
    const initial = upsertManagedBlock("before", "first");
    const next = upsertManagedBlock(initial, "second");
    expect(next).toContain("second");
    expect(next).not.toContain("first");
  });
});
