import { describe, expect, it, vi } from "vitest";
import { clearAudioCache, getAudioCacheStats, reconcileAudioCache } from "../src/services/audio-cache-service.js";
describe("audio cache service", () => {
  it("counts actual audio responses and clears only the audio cache", async () => {
    const audioCache = { keys: vi.fn().mockResolvedValue(["a", "b"]), match: vi.fn().mockResolvedValue({ headers: new Headers({ "Content-Length": "12" }) }) };
    const caches = { open: vi.fn().mockResolvedValue(audioCache), delete: vi.fn().mockResolvedValue(true) };
    await expect(getAudioCacheStats(caches)).resolves.toEqual({ count: 2, bytes: 24 });
    await clearAudioCache(caches);
    expect(caches.delete).toHaveBeenCalledWith("dictionary-audio-v1");
  });
  it("reconciles persisted metadata from the actual named cache", async () => {
    const cache = { keys: vi.fn().mockResolvedValue([{ url: "https://example.test/a.mp3" }]), match: vi.fn().mockResolvedValue({ headers: new Headers({ "Content-Length": "9" }) }) };
    const store = { replace: vi.fn() };
    await expect(reconcileAudioCache({ open: vi.fn().mockResolvedValue(cache) }, store)).resolves.toEqual({ count: 1, bytes: 9 });
    expect(store.replace).toHaveBeenCalledWith([expect.objectContaining({ url: "https://example.test/a.mp3", bytes: 9 })]);
  });
});
