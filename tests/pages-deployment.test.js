import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";

const readProjectFile = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

describe("portable PWA paths", () => {
  it("keeps document assets relative to the deployed subdirectory", async () => {
    const html = await readProjectFile("index.html");

    expect(html).toContain('href="./manifest.webmanifest"');
    expect(html).toContain('href="./icons/icon-192.png"');
  });

  it("keeps the installed app inside the directory containing its manifest", async () => {
    const manifest = JSON.parse(await readProjectFile("pwa-public/manifest.webmanifest"));

    expect(manifest.start_url).toBe("./");
    expect(manifest.scope).toBe("./");
    expect(manifest.icons.map(({ src }) => src)).toEqual([
      "icons/icon-192.png",
      "icons/icon-512.png",
    ]);
  });

  it("builds and publishes the GitHub project at /yasiwang/", async () => {
    const config = await readProjectFile("vite.pages.config.js").catch(() => "");
    const workflow = await readProjectFile(".github/workflows/pages.yml").catch(() => "");

    expect(config).toContain('base: "/yasiwang/"');
    expect(config).toContain('outDir: "dist-pages"');
    expect(workflow).toContain("pnpm build:pages");
    expect(workflow).toContain("actions/deploy-pages@v4");
    expect(workflow).not.toContain("enablement: true");
  });

  it("caches only first-play dictionary MP3 files at runtime", async () => {
    expect(await readProjectFile("src/audio-cache-name.js")).toContain('"dictionary-audio-v1"');
    for (const path of ["vite.pwa.config.js", "vite.pages.config.js"]) {
      const config = await readProjectFile(path);
      expect(config).toContain("CacheFirst");
      expect(config).toContain("AUDIO_CACHE_NAME");
      expect(config).toContain("audio/words");
      expect(config).toContain("dict.youdao.com");
      expect(config).toContain("statuses: [0, 200]");
      expect(config.match(/globPatterns:\s*\[([^\]]+)\]/)?.[1]).not.toContain("mp3");
    }
  });
});
