import { describe, expect, it } from "vitest";
import { chooseBritishPronunciation, fetchCommonsFile, isAllowedLicense, parseCommonsPageId } from "../scripts/lib/pronunciation-source.mjs";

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
});
