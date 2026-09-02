import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { routes } from "../src/main.js";

const readMainSource = () => readFile(new URL("../src/main.js", import.meta.url), "utf8");

describe("application routes", () => {
  it("exposes the four bottom navigation destinations", () => {
    expect(Object.keys(routes)).toEqual(["library", "wrong", "stats", "settings"]);
  });
});

describe("word flag application wiring", () => {
  it("loads live flags and passes them to every automatic session", async () => {
    const source = await readMainSource();
    const automaticSessions = source.match(/buildSession\(\{[^)]*wordFlagsById:\s*wordFlags[^)]*\}\)/g) ?? [];
    const fullStateLoads = [...source.matchAll(/\[progress, wordFlags, settings, dailyStats\]\s*=\s*await Promise\.all\(\[([\s\S]*?)\]\);/g)];

    expect(source).toContain("store.getAllWordFlags()");
    expect(automaticSessions).toHaveLength(2);
    expect(fullStateLoads).toHaveLength(3);
    fullStateLoads.forEach(([, calls]) => expect(calls).toContain("store.getAllWordFlags()"));
  });

  it("uses live flags in library, wrong, and backup flows", async () => {
    const source = await readMainSource();

    expect(source).toMatch(/renderLibrary\(page,\s*\{[^}]*wordFlags/);
    expect(source).toMatch(/renderWrong\(page,\s*\{[^}]*wordFlags/);
    expect(source).toContain("buildStarredRows(catalog, progress, wordFlags)");
    expect(source).toMatch(/const snapshot = \{[^}]*wordFlags/);
  });

  it("supplies star, exclude, and restore actions to flag-aware views", async () => {
    const source = await readMainSource();

    expect(source).toContain("renderWordCollection(page");
    expect(source).toMatch(/renderWordCollection\([\s\S]*?toggleStar\(id\)[\s\S]*?getAllWordFlags\(\)[\s\S]*?renderCurrentRoute\(\)[\s\S]*?restore\(id\)[\s\S]*?getAllWordFlags\(\)[\s\S]*?renderCurrentRoute\(\)/);
    expect(source).toMatch(/renderStudy\([\s\S]*?toggleStar\(id\)[\s\S]*?getAllWordFlags\(\)[\s\S]*?showStudy\(false\)[\s\S]*?exclude\(id\)/);
  });

  it("routes both terminal study actions through the shared controller", async () => {
    const source = await readMainSource();

    expect(source).toMatch(/async function advanceStudy\(\)[\s\S]*?completedSessions/);
    expect(source).toContain("const terminalStudy = createStudyTerminalController(");
    expect(source).toMatch(/rate\(rating\)\s*\{\s*return terminalStudy\.rate\(word\.id, rating\);\s*\}/);
    expect(source).toMatch(/exclude\(id\)\s*\{\s*return terminalStudy\.exclude\(id\);\s*\}/);
  });
});
