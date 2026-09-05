import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("compact revealed-card layout", () => {
  it("shrinks the revealed card and reserves bottom safe-area space for the mastered action", async () => {
    const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
    const revealedRule = css.match(/\.word-card\.revealed\s*\{([^}]*)\}/)?.[1] ?? "";
    const screenRule = css.match(/\.study-screen\s*\{([^}]*)\}/)?.[1] ?? "";

    expect(revealedRule).toMatch(/min-height:\s*(?:2\d\d|3[0-2]\d)px/);
    expect(revealedRule).toContain("flex:");
    expect(screenRule).toContain("safe-area-inset-bottom");
  });
});
