import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createAudioCacheStore } from "../src/data/audio-cache-store.js";
describe("audio cache metadata store", () => {
  it("replaces and clears only its own cache index rows", async () => {
    const store = createAudioCacheStore({ dbName: `audio-${crypto.randomUUID()}` });
    await store.replace([{ url: "https://example.test/audio.mp3", bytes: 12, cachedAt: 1 }]);
    expect(await store.getAll()).toEqual([{ url: "https://example.test/audio.mp3", bytes: 12, cachedAt: 1 }]);
    await store.clear(); expect(await store.getAll()).toEqual([]);
  });
});
