import { createHash } from "node:crypto";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { buildPronunciationCatalog, verifyPronunciationCatalog } from "../scripts/build-pronunciation-catalog.mjs";

describe("pronunciation catalog builder", () => {
  it("keeps only verified files and resumes matching output without redownloading", async () => {
    const root = await mkdtemp(join(tmpdir(), "audio-catalog-")); let downloads = 0;
    const fetchImpl = vi.fn(async (url) => {
      const value = String(url);
      if (value.includes("dictionaryapi")) return value.endsWith("/missing")
        ? { ok: false, status: 404 }
        : { ok: true, json: async () => [{ phonetics: [{ audio: "https://media.example/en-gb.ogg", sourceUrl: "https://commons.wikimedia.org/w/index.php?curid=7", license: "CC BY 4.0" }] }] };
      if (value.includes("en.wiktionary.org")) return { ok: false, status: 404 };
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

  it("falls back to a verified UK Wiktionary recording when Free Dictionary has no eligible candidate", async () => {
    const root = await mkdtemp(join(tmpdir(), "audio-wiki-"));
    const fetchImpl = vi.fn(async (url) => {
      const value = String(url);
      if (value.includes("dictionaryapi")) return { ok: false, status: 404 };
      if (value.includes("en.wiktionary.org")) return { ok: true, json: async () => ({ parse: { wikitext: { "*": "==English==\n{{audio|en|En-uk-hello.ogg|a=UK}}" } } }) };
      if (value.includes("wikimedia.org/w/api")) return { ok: true, json: async () => ({ query: { pages: { 8: { imageinfo: [{ url: "https://media.example/hello.ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:En-uk-hello.ogg", mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY 3.0 us" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/3.0/us/" }, Artist: { value: "Alice" } } }] } } } }) };
      return { ok: true, arrayBuffer: async () => new TextEncoder().encode("audio").buffer };
    });
    const manifest = await buildPronunciationCatalog({ catalog: { words: { hello: { id: "hello", word: "hello" } } }, rootDir: root, fetchImpl, transcode: async (_input, output) => { const { writeFile } = await import("node:fs/promises"); await writeFile(output, "mp3"); } });
    expect(manifest.entries.hello).toMatchObject({ word: "hello", accent: "en-GB", licenseName: "CC BY 3.0 us" });
  });

  it("uses three workers, preserves deterministic results, and resumes completed recordings", async () => {
    const root = await mkdtemp(join(tmpdir(), "audio-pool-")); let active = 0; let peak = 0; let downloads = 0; let transcodes = 0;
    const events = [];
    const words = Object.fromEntries(["one", "two", "three", "four", "five", "six"].map((word) => [word, { id: word, word }]));
    let releaseSlowWord; const slowWord = new Promise((resolve) => { releaseSlowWord = resolve; }); const slowReleaseTimer = setTimeout(releaseSlowWord, 250);
    const wordForInput = new Map(Object.keys(words).map((word) => [createHash("sha256").update(word).digest("hex").slice(0, 24), word]));
    const fetchImpl = async (url) => {
      const value = String(url);
      if (value.includes("dictionaryapi")) {
        const word = decodeURIComponent(value.split("/").at(-1)); events.push(`start:${word}`); active += 1; peak = Math.max(peak, active); if (word === "one") await slowWord; else await new Promise((resolve) => setTimeout(resolve, 5)); if (word === "four") releaseSlowWord(); active -= 1;
        return { ok: true, json: async () => [{ phonetics: [{ audio: `https://media.example/${word}.ogg`, sourceUrl: `https://commons.wikimedia.org/w/index.php?curid=${word}`, license: "CC BY 4.0" }] }] };
      }
      if (value.includes("wikimedia.org/w/api")) { const title = new URL(url).searchParams.get("pageids"); return { ok: true, json: async () => ({ query: { pages: { [title]: { imageinfo: [{ url: `https://media.example/${title}.ogg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${title}.ogg`, mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/4.0/" }, Artist: { value: "Alice" } } }] } } } }) }; }
      downloads += 1; return { ok: true, arrayBuffer: async () => new TextEncoder().encode(value).buffer };
    };
    const transcode = async (input, output) => { await new Promise((resolve) => setTimeout(resolve, 5)); const { writeFile } = await import("node:fs/promises"); await writeFile(output, "mp3"); events.push(`complete:${wordForInput.get(input.split(/[\\/]/).at(-1).split(".")[0])}`); transcodes += 1; };
    const result = await buildPronunciationCatalog({ catalog: { words }, rootDir: root, fetchImpl, transcode });
    expect(peak).toBe(3);
    expect(events.indexOf("start:four")).toBeLessThan(events.indexOf("complete:one"));
    expect(Object.keys(result.entries)).toEqual(["one", "two", "three", "four", "five", "six"]);
    expect(result.summary).toMatchObject({ licensed: 6, errors: 0, missing: 0 });
    expect(await verifyPronunciationCatalog({ rootDir: root })).toMatchObject({ count: 6 });
    const resumed = await buildPronunciationCatalog({ catalog: { words }, rootDir: root, fetchImpl, transcode });
    expect(resumed.summary).toMatchObject({ licensed: 6, resumed: 6, errors: 0, missing: 0 });
    expect(downloads).toBe(6);
    expect(transcodes).toBe(6);
    clearTimeout(slowReleaseTimer);
  });

  it("opens the Free Dictionary breaker after three 5xx responses and continues with Wiktionary", async () => {
    const root = await mkdtemp(join(tmpdir(), "audio-breaker-")); const dictionaryWords = []; const wiktionaryWords = [];
    const words = Object.fromEntries(["one", "two", "three", "four", "five", "six"].map((word) => [word, { id: word, word }]));
    const fetchImpl = async (url) => {
      const value = String(url);
      if (value.includes("dictionaryapi")) { dictionaryWords.push(decodeURIComponent(value.split("/").at(-1))); return { ok: false, status: 522 }; }
      if (value.includes("en.wiktionary.org")) { const word = new URL(url).searchParams.get("page"); wiktionaryWords.push(word); return { ok: true, json: async () => ({ parse: { wikitext: { "*": `==English==\n{{audio|en|En-uk-${word}.ogg|a=UK}}` } } }) }; }
      if (value.includes("wikimedia.org/w/api")) return { ok: true, json: async () => ({ query: { pages: { 1: { imageinfo: [{ url: "https://media.example/audio.ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:audio.ogg", mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/4.0/" }, Artist: { value: "Alice" } } }] } } } }) };
      return { ok: true, arrayBuffer: async () => new TextEncoder().encode(value).buffer };
    };
    const result = await buildPronunciationCatalog({ catalog: { words }, rootDir: root, fetchImpl, transcode: async (_input, output) => { const { writeFile } = await import("node:fs/promises"); await writeFile(output, "mp3"); } });
    expect(dictionaryWords).toEqual(["one", "two", "three"]);
    expect(wiktionaryWords).toEqual(["one", "two", "three", "four", "five", "six"]);
    expect(result.summary).toMatchObject({ licensed: 6, missing: 0, errors: 0 });
  });
});
