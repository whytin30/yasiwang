import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

describe("compact revealed-card layout", () => {
  it("shrinks the revealed card and reserves bottom safe-area space for the mastered action", async () => {
    const css = await readFile(new URL("../src/styles.css", import.meta.url), "utf8");
    const revealedRule = css.match(/\.word-card\.revealed\s*\{([^}]*)\}/)?.[1] ?? "";
    const screenRule = css.match(/\.study-screen\s*\{([^}]*)\}/)?.[1] ?? "";
    const masteredRule = css.match(/\.mastered-button\s*\{([^}]*)\}/)?.[1] ?? "";
    const actionsRule = css.match(/\.study-actions\s*\{([^}]*)\}/)?.[1] ?? "";
    const answerRule = css.match(/\.answer-word\s*\{([^}]*)\}/)?.[1] ?? "";

    expect(revealedRule).toMatch(/min-height:\s*3[0-6]\dpx/);
    expect(revealedRule).toContain("flex: 1");
    expect(screenRule).toContain("safe-area-inset-bottom");
    expect(actionsRule).toContain("margin-top: 8px");
    expect(actionsRule).not.toContain("margin-top: auto");
    expect(masteredRule).not.toContain("margin-top: auto");
    expect(answerRule).toContain("68px");
  });
});
