import { AUDIO_CACHE_NAME } from "../audio-cache-name.js";

export function createAudioService({ manifest = { entries: {} }, fallbackSpeech, AudioCtor = globalThis.Audio, cacheStorage = globalThis.caches } = {}) {
  let active = null;
  const resolvePath = (path) => new URL(path, globalThis.document?.baseURI ?? "https://local.invalid/").href;
  const fallback = (word, options) => { fallbackSpeech?.speak?.(word.word ?? word, options); return "system"; };
  async function removeCached(path) {
    try { await cacheStorage?.open?.(AUDIO_CACHE_NAME).then((cache) => cache.delete(resolvePath(path))); } catch { /* cache is best effort */ }
  }
  return {
    async play(word, speechOptions = {}) {
      const entry = manifest.entries?.[word.id];
      if (!entry || !AudioCtor) return fallback(word, speechOptions);
      active?.pause?.();
      const audio = new AudioCtor(resolvePath(entry.path)); active = audio;
      return new Promise((resolve) => {
        let settled = false; let fallbackStarted = false;
        const fail = async () => { if (fallbackStarted) return; fallbackStarted = true; await removeCached(entry.path); const result = fallback(word, speechOptions); if (!settled) { settled = true; resolve(result); } };
        audio.addEventListener?.("error", fail, { once: true });
        audio.addEventListener?.("ended", () => { if (!settled) { settled = true; resolve("dictionary"); } }, { once: true });
        Promise.resolve(audio.play()).then(() => { if (!settled) { settled = true; resolve("dictionary"); } }).catch(fail);
      });
    },
    stop() { active?.pause?.(); active = null; fallbackSpeech?.stop?.(); },
  };
}
