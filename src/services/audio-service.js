import { AUDIO_CACHE_NAME, ONLINE_AUDIO_CACHE_NAME } from "../audio-cache-name.js";

export function createAudioService({ manifest = { entries: {} }, fallbackSpeech, AudioCtor = globalThis.Audio, cacheStorage = globalThis.caches } = {}) {
  let active = null;
  const resolvePath = (path) => new URL(path, globalThis.document?.baseURI ?? "https://local.invalid/").href;
  const fallback = (word, options) => { fallbackSpeech?.speak?.(word.word ?? word, options); return "system"; };
  async function removeCached(path, cacheName = AUDIO_CACHE_NAME) {
    try { await cacheStorage?.open?.(cacheName).then((cache) => cache.delete(resolvePath(path))); } catch { /* cache is best effort */ }
  }
  return {
    async play(word, speechOptions = {}) {
      const entry = manifest.entries?.[word.id];
      if (speechOptions.engine === "system" || !AudioCtor) return fallback(word, speechOptions);
      const useBundled = Boolean(entry && speechOptions.accent !== "en-US");
      const online = speechOptions.engine === "online" && !useBundled;
      if (!entry && !online) return fallback(word, speechOptions);
      const source = useBundled
        ? resolvePath(entry.path)
        : `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(word.word ?? word)}&type=${speechOptions.accent === "en-GB" ? 1 : 2}`;
      active?.pause?.();
      const audio = new AudioCtor(source); active = audio;
      return new Promise((resolve) => {
        let settled = false; let fallbackStarted = false;
        const fail = async () => { if (fallbackStarted) return; fallbackStarted = true; await removeCached(useBundled ? entry.path : source, online ? ONLINE_AUDIO_CACHE_NAME : AUDIO_CACHE_NAME); const result = fallback(word, speechOptions); if (!settled) { settled = true; resolve(result); } };
        audio.addEventListener?.("error", fail, { once: true });
        const result = online ? "online" : "dictionary";
        audio.addEventListener?.("ended", () => { if (!settled) { settled = true; resolve(result); } }, { once: true });
        Promise.resolve(audio.play()).then(() => { if (!settled) { settled = true; resolve(result); } }).catch(fail);
      });
    },
    stop() { active?.pause?.(); active = null; fallbackSpeech?.stop?.(); },
  };
}
