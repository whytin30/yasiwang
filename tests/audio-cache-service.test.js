import { describe, expect, it, vi } from "vitest";
import { clearAudioCache, getAudioCacheStats, reconcileAudioCache } from "../src/services/audio-cache-service.js";
describe("audio cache service", () => {
  it("counts actual audio responses and clears only the audio cache", async () => {
    const audioCache = { keys: vi.fn().mockResolvedValue(["a", "b"]), match: vi.fn().mockResolvedValue({ headers: new Headers({ "Content-Length": "12" }) }) };
    const caches = { open: vi.fn().mockResolvedValue(audioCache), delete: vi.fn().mockResolvedValue(true) };
    await expect(getAudioCacheStats(caches)).resolves.toEqual({ count: 4, bytes: 48 });
    await clearAudioCache(caches);
    expect(caches.delete).toHaveBeenCalledWith("dictionary-audio-v1");
    expect(caches.delete).toHaveBeenCalledWith("youdao-pronunciation-v1");
  });
  it("reconciles persisted metadata from the actual named cache", async () => {
    const cache = { keys: vi.fn().mockResolvedValue([{ url: "https://example.test/a.mp3" }]), match: vi.fn().mockResolvedValue({ headers: new Headers({ "Content-Length": "9" }) }) };
    const emptyCache = { keys: vi.fn().mockResolvedValue([]), match: vi.fn() };
    const store = { replace: vi.fn() };
    await expect(reconcileAudioCache({ open: vi.fn(async (name) => name === "dictionary-audio-v1" ? cache : emptyCache) }, store)).resolves.toEqual({ count: 1, bytes: 9 });
    expect(store.replace).toHaveBeenCalledWith([expect.objectContaining({ url: "https://example.test/a.mp3", bytes: 9 })]);
  });
});
