import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildPronunciationCatalog } from "../scripts/build-pronunciation-catalog.mjs";

describe("pronunciation catalog builder", () => {
  it("keeps only verified files and resumes matching output without redownloading", async () => {
    const root = await mkdtemp(join(tmpdir(), "audio-catalog-")); let downloads = 0;
    const fetchImpl = vi.fn(async (url) => {
      const value = String(url);
      if (value.includes("dictionaryapi")) return value.endsWith("/missing")
        ? { ok: false, status: 404 }
        : { ok: true, json: async () => [{ phonetics: [{ audio: "https://media.example/en-gb.ogg", sourceUrl: "https://commons.wikimedia.org/w/index.php?curid=7", license: "CC BY 4.0" }] }] };
      if (value.includes("wikimedia.org/w/api")) return { ok: true, json: async () => ({ query: { pages: { 7: { imageinfo: [{ url: "https://media.example/en-gb.ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:test.ogg", mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/4.0/" }, Artist: { value: "Alice" } } }] } } } }) };
      downloads += 1; return { ok: true, arrayBuffer: async () => new TextEncoder().encode("audio").buffer };
    });
    const options = { catalog: { words: { good: { id: "good", word: "good" }, missing: { id: "missing", word: "missing" } } }, rootDir: root, fetchImpl, transcode: async (_input, output) => { const { writeFile } = await import("node:fs/promises"); await writeFile(output, "mp3"); } };
    const first = await buildPronunciationCatalog(options);
    expect(Object.keys(first.entries)).toEqual(["good"]); expect(downloads).toBe(1);
    const second = await buildPronunciationCatalog(options);
    expect(Object.keys(second.entries)).toEqual(["good"]); expect(downloads).toBe(1);
    expect(JSON.parse(await readFile(join(root, "src/data/audio-manifest.json"), "utf8")).entries.good.licenseName).toBe("CC BY 4.0");
  });
});
