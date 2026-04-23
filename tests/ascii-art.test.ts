import { describe, expect, it } from "vitest";

import {
  compactIcon,
  compactWordmark,
  getAsciiArtWidth,
  heroIcon,
  selectIcon,
  selectWordmark,
  tinyIcon,
  tinyWordmark,
  wideWordmark
} from "../src/core/ascii-art.js";

describe("ascii art selection", () => {
  it("uses the wide wordmark for wide terminals", () => {
    expect(selectWordmark(getAsciiArtWidth(wideWordmark) + 4)).toContain("██████");
  });

  it("falls back to the compact wordmark for medium terminals", () => {
    const selected = selectWordmark(getAsciiArtWidth(compactWordmark) + 2);
    expect(selected).toContain("▗▄▄▖");
    expect(selected).not.toBe(wideWordmark.trimEnd());
  });

  it("uses the tiny wordmark for narrow terminals", () => {
    expect(selectWordmark(10)).toBe(tinyWordmark.trimEnd());
  });

  it("uses the hero icon for wide terminals", () => {
    expect(selectIcon(getAsciiArtWidth(heroIcon) + 4)).toContain("▗▄▄▄▄▖");
  });

  it("falls back to the compact icon for medium terminals", () => {
    expect(selectIcon(getAsciiArtWidth(compactIcon) + 2)).toContain("▗█▀▀▀█▖");
  });

  it("uses the tiny icon for narrow terminals", () => {
    expect(selectIcon(6)).toBe(tinyIcon.trimEnd());
  });
});
