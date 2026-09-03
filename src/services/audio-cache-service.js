import { AUDIO_CACHE_NAME } from "../audio-cache-name.js";

async function responseBytes(response) {
  const header = Number(response.headers?.get?.("Content-Length"));
  return Number.isFinite(header) && header >= 0 ? header : (await response.clone().blob()).size;
}
export async function getAudioCacheStats(cacheStorage = globalThis.caches) {
  try { const cache = await cacheStorage?.open?.(AUDIO_CACHE_NAME); const keys = await cache?.keys?.() ?? []; const bytes = (await Promise.all(keys.map(async (key) => responseBytes(await cache.match(key))))).reduce((sum, value) => sum + value, 0); return { count: keys.length, bytes }; } catch { return { count: 0, bytes: 0 }; }
}
export async function reconcileAudioCache(cacheStorage = globalThis.caches, store) {
  try { const cache = await cacheStorage?.open?.(AUDIO_CACHE_NAME); const keys = await cache?.keys?.() ?? []; const entries = await Promise.all(keys.map(async (key) => ({ url: typeof key === "string" ? key : key.url, bytes: await responseBytes(await cache.match(key)), cachedAt: Date.now() }))); await store?.replace?.(entries); return { count: entries.length, bytes: entries.reduce((sum, entry) => sum + entry.bytes, 0) }; } catch { await store?.replace?.([]); return { count: 0, bytes: 0 }; }
}
export async function clearAudioCache(cacheStorage = globalThis.caches, store) { await cacheStorage?.delete?.(AUDIO_CACHE_NAME); await store?.clear?.(); }
