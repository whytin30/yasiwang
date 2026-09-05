import { AUDIO_CACHE_NAME, ONLINE_AUDIO_CACHE_NAME } from "../audio-cache-name.js";

export function createAudioService({ manifest = { entries: {} }, fallbackSpeech, AudioCtor = globalThis.Audio, cacheStorage = globalThis.caches } = {}) {
  let active = null;
  const prepared = new Map();
  const failedAt = new Map();
  const resolvePath = (path) => new URL(path, globalThis.document?.baseURI ?? "https://local.invalid/").href;
  const fallback = (word, options) => { fallbackSpeech?.speak?.(word.word ?? word, options); return "system"; };
  async function removeCached(path, cacheName = AUDIO_CACHE_NAME) {
    try { await cacheStorage?.open?.(cacheName).then((cache) => cache.delete(resolvePath(path))); } catch { /* cache is best effort */ }
  }
  function targetFor(word, speechOptions) {
    if (speechOptions.engine === "system" || !AudioCtor) return null;
    const entry = manifest.entries?.[word.id];
    const useBundled = Boolean(entry && speechOptions.accent !== "en-US");
    const online = speechOptions.engine === "online" && !useBundled;
    if (!entry && !online) return null;
    const onlineText = String(word.word ?? word)
      .replace(/&/g, " and ")
      .replace(/[()[\]{},;:/\\]/g, " ")
      .replace(/[-‐‑–—]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (online && !onlineText) return null;
    return {
      entry,
      useBundled,
      online,
      source: useBundled
        ? resolvePath(entry.path)
        : `https://dict.youdao.com/dictvoice?audio=${encodeURIComponent(onlineText)}&type=${speechOptions.accent === "en-GB" ? 1 : 2}`,
    };
  }

  function configure(audio, speechOptions) {
    const playbackRate = Number(speechOptions.playbackRate);
    audio.playbackRate = Number.isFinite(playbackRate) ? Math.min(2, Math.max(0.5, playbackRate)) : 1;
  }

  function prepare(target, speechOptions) {
    const existing = prepared.get(target.source);
    if (existing) { configure(existing, speechOptions); return existing; }
    const audio = new AudioCtor(target.source);
    audio.preload = "auto";
    configure(audio, speechOptions);
    audio.load?.();
    prepared.set(target.source, audio);
    audio.addEventListener?.("error", () => {
      prepared.delete(target.source);
      failedAt.set(target.source, Date.now());
    }, { once: true });
    if (prepared.size > 2) prepared.delete(prepared.keys().next().value);
    return audio;
  }

  return {
    preload(word, speechOptions = {}) {
      const target = targetFor(word, speechOptions);
      if (!target) return false;
      prepare(target, speechOptions);
      return true;
    },

    async play(word, speechOptions = {}) {
      const target = targetFor(word, speechOptions);
      if (!target) return fallback(word, speechOptions);
      const failedTime = failedAt.get(target.source);
      if (failedTime && Date.now() - failedTime < 30000) return fallback(word, speechOptions);
      failedAt.delete(target.source);
      active?.pause?.();
      const audio = prepared.get(target.source) ?? new AudioCtor(target.source);
      prepared.delete(target.source);
      configure(audio, speechOptions);
      active = audio;
      return new Promise((resolve) => {
        let settled = false; let fallbackStarted = false;
        const fail = async () => { if (fallbackStarted) return; fallbackStarted = true; failedAt.set(target.source, Date.now()); await removeCached(target.useBundled ? target.entry.path : target.source, target.online ? ONLINE_AUDIO_CACHE_NAME : AUDIO_CACHE_NAME); const result = fallback(word, speechOptions); if (!settled) { settled = true; resolve(result); } };
        audio.addEventListener?.("error", fail, { once: true });
        const result = target.online ? "online" : "dictionary";
        audio.addEventListener?.("ended", () => { if (!settled) { settled = true; resolve(result); } }, { once: true });
        Promise.resolve(audio.play()).then(() => { if (!settled) { settled = true; resolve(result); } }).catch(fail);
      });
    },
    stop() { active?.pause?.(); active = null; fallbackSpeech?.stop?.(); },
  };
}
