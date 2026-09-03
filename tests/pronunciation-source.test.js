import { describe, expect, it } from "vitest";
import { chooseBritishPronunciation, fetchCommonsFile, fetchCommonsFileByTitle, isAllowedLicense, parseCommonsPageId, parseCommonsFilesByTitle, parseWiktionaryAudioTemplates, parseWiktionaryQueryPages } from "../scripts/lib/pronunciation-source.mjs";

describe("pronunciation source", () => {
  it("prefers a licensed British pronunciation and rejects incomplete entries", () => {
    expect(chooseBritishPronunciation([
      { audio: "https://audio.example/us.mp3", sourceUrl: "https://commons.wikimedia.org/w/index.php?curid=4", license: "CC BY 4.0" },
      { audio: "https://audio.example/en-gb.mp3", sourceUrl: "https://commons.wikimedia.org/w/index.php?curid=5", license: "CC BY-SA 4.0" },
    ])).toMatchObject({ audioUrl: "https://audio.example/en-gb.mp3" });
    expect(chooseBritishPronunciation([{ audio: "x", license: "CC BY 4.0" }])).toBeNull();
  });

  it("normalizes allowed licences and extracts a Commons page id", () => {
    expect(isAllowedLicense("CC BY-SA 4.0")).toBe(true);
    expect(isAllowedLicense("CC BY 3.0 us")).toBe(true);
    expect(isAllowedLicense("cc0")).toBe(true);
    expect(isAllowedLicense("CC BY-NC 4.0")).toBe(false);
    expect(parseCommonsPageId("https://commons.wikimedia.org/w/index.php?curid=12345")).toBe("12345");
  });

  it("reads exact licensed Commons file metadata", async () => {
    const file = await fetchCommonsFile("123", async () => ({ ok: true, json: async () => ({ query: { pages: {
      123: { imageinfo: [{ url: "https://upload.wikimedia.org/hello.ogg", mime: "audio/ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:Hello.ogg", extmetadata: {
        LicenseShortName: { value: "CC BY-SA 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by-sa/4.0/" }, Artist: { value: "<b>Alice</b>" },
      } }] },
    } } }) }));
    expect(file).toEqual({ downloadUrl: "https://upload.wikimedia.org/hello.ogg", sourcePageUrl: "https://commons.wikimedia.org/wiki/File:Hello.ogg", author: "Alice", licenseName: "CC BY-SA 4.0", licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/", originalFormat: "ogg" });
  });

  it("reads only English Wiktionary audio templates and ranks UK audio first", () => {
    const entries = parseWiktionaryAudioTemplates(`==English==\n{{audio|en|En-us-hello.ogg|a=US}}\n{{audio|en|En-uk-hello.ogg|a=UK}}\n==French==\n{{audio|en|ignored.ogg|a=UK}}`);
    expect(entries).toEqual([{ fileTitle: "File:En-uk-hello.ogg", accent: "en-GB" }, { fileTitle: "File:En-us-hello.ogg", accent: "en-US" }]);
  });

  it("queries Commons metadata by exact file title", async () => {
    const file = await fetchCommonsFileByTitle("File:En-uk-hello.ogg", async (url) => {
      expect(new URL(url).searchParams.get("titles")).toBe("File:En-uk-hello.ogg");
      return { ok: true, json: async () => ({ query: { pages: { 9: { imageinfo: [{ url: "https://upload.wikimedia.org/hello.ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:En-uk-hello.ogg", mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY 3.0 us" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/3.0/us/" }, Artist: { value: "Alice" } } }] } } } }) };
    });
    expect(file).toMatchObject({ downloadUrl: "https://upload.wikimedia.org/hello.ogg", licenseName: "CC BY 3.0 us" });
  });

  it("maps normalized and redirected Wiktionary query pages to requested words", () => {
    const pages = parseWiktionaryQueryPages({ query: {
      normalized: [{ from: "colour", to: "Colour" }], redirects: [{ from: "Colour", to: "Color" }, { from: "old-color", to: "Color" }], pages: [
        { title: "Color", revisions: [{ slots: { main: { content: "==English==\n{{audio|en|En-us-color.ogg}}\n{{audio|en|En-uk-color.ogg|a=UK}}" } } }] },
        { title: "Absent", missing: true },
      ],
    } }, ["colour", "old-color", "absent"]);
    expect(pages.get("colour").map(({ fileTitle }) => fileTitle)).toEqual(["File:En-uk-color.ogg", "File:En-us-color.ogg"]);
    expect(pages.get("old-color")).toEqual(pages.get("colour"));
    expect(pages.get("absent")).toEqual([]);
  });

  it("parses only allowed Commons metadata pages from a batched response", () => {
    const files = parseCommonsFilesByTitle({ query: { pages: [
      { title: "File:En-uk-color.ogg", imageinfo: [{ url: "https://upload.wikimedia.org/uk.ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:En-uk-color.ogg", mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by/4.0/" }, Artist: { value: "<b>Alice</b>" } } }] },
      { title: "File:En-us-color.ogg", imageinfo: [{ url: "https://upload.wikimedia.org/us.ogg", descriptionurl: "https://commons.wikimedia.org/wiki/File:En-us-color.ogg", mime: "audio/ogg", extmetadata: { LicenseShortName: { value: "CC BY-NC 4.0" }, LicenseUrl: { value: "https://creativecommons.org/licenses/by-nc/4.0/" } } }] },
    ] } });
    expect(files.get("file:en-uk-color.ogg")).toMatchObject({ downloadUrl: "https://upload.wikimedia.org/uk.ogg", author: "Alice" });
    expect(files.has("file:en-us-color.ogg")).toBe(false);
  });
});
