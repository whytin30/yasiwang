import { AUDIO_CACHE_NAME, ONLINE_AUDIO_CACHE_NAME } from "../audio-cache-name.js";

const CACHE_NAMES = [AUDIO_CACHE_NAME, ONLINE_AUDIO_CACHE_NAME];

async function responseBytes(response) {
  const header = Number(response.headers?.get?.("Content-Length"));
  return Number.isFinite(header) && header >= 0 ? header : (await response.clone().blob()).size;
}
export async function getAudioCacheStats(cacheStorage = globalThis.caches) {
  try { const groups = await Promise.all(CACHE_NAMES.map(async (name) => { const cache = await cacheStorage?.open?.(name); const keys = await cache?.keys?.() ?? []; const bytes = (await Promise.all(keys.map(async (key) => responseBytes(await cache.match(key))))).reduce((sum, value) => sum + value, 0); return { count: keys.length, bytes }; })); return groups.reduce((total, group) => ({ count: total.count + group.count, bytes: total.bytes + group.bytes }), { count: 0, bytes: 0 }); } catch { return { count: 0, bytes: 0 }; }
}
export async function reconcileAudioCache(cacheStorage = globalThis.caches, store) {
  try { const groups = await Promise.all(CACHE_NAMES.map(async (name) => { const cache = await cacheStorage?.open?.(name); const keys = await cache?.keys?.() ?? []; return Promise.all(keys.map(async (key) => ({ url: typeof key === "string" ? key : key.url, bytes: await responseBytes(await cache.match(key)), cachedAt: Date.now() }))); })); const entries = groups.flat(); await store?.replace?.(entries); return { count: entries.length, bytes: entries.reduce((sum, entry) => sum + entry.bytes, 0) }; } catch { await store?.replace?.([]); return { count: 0, bytes: 0 }; }
}
export async function clearAudioCache(cacheStorage = globalThis.caches, store) { await Promise.all(CACHE_NAMES.map((name) => cacheStorage?.delete?.(name))); await store?.clear?.(); }
