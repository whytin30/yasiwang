const BRITISH_FEMALE_NAMES = [
  "serena",
  "martha",
  "sonia",
  "libby",
  "kate",
  "hazel",
  "susan",
  "shelley",
  "female",
];

const FEMALE_NAMES = [
  ...BRITISH_FEMALE_NAMES,
  "ava",
  "samantha",
  "allison",
  "zoe",
  "victoria",
  "moira",
  "tessa",
  "karen",
  "fiona",
];

function voiceLabel(voice) {
  return `${voice.name ?? ""} ${voice.voiceURI ?? ""}`.toLowerCase();
}

function isRecommendedVoice(voice) {
  const label = voiceLabel(voice);
  return voice.localService === true
    && FEMALE_NAMES.some((name) => label.includes(name))
    && /premium|enhanced|natural|neural/.test(label);
}

function preferredBritishFemale(voices) {
  return voices
    .filter((voice) => voice.lang?.toLowerCase() === "en-gb")
    .map((voice) => {
      const label = voiceLabel(voice);
      const femaleIndex = BRITISH_FEMALE_NAMES.findIndex((name) => label.includes(name));
      const qualityBonus = /premium|enhanced|natural|neural/.test(label) ? 20 : 0;
      return { voice, score: femaleIndex < 0 ? -1 : 100 - femaleIndex + qualityBonus };
    })
    .filter(({ score }) => score >= 0)
    .sort((left, right) => right.score - left.score)[0]?.voice;
}

function voiceId(voice) {
  return voice.voiceURI || `${voice.name}|${voice.lang}`;
}

function englishVoices(voices) {
  return voices
    .filter((voice) => voice.lang?.toLowerCase().startsWith("en"))
    .sort((left, right) => {
      const leftPreferred = isRecommendedVoice(left) ? 0 : preferredBritishFemale([left]) ? 1 : left.lang?.toLowerCase() === "en-gb" ? 2 : 3;
      const rightPreferred = isRecommendedVoice(right) ? 0 : preferredBritishFemale([right]) ? 1 : right.lang?.toLowerCase() === "en-gb" ? 2 : 3;
      return leftPreferred - rightPreferred || left.name.localeCompare(right.name);
    });
}

export function createSpeechService(
  synthesis = typeof window !== "undefined" ? window.speechSynthesis : null,
  Utterance = typeof window !== "undefined" ? window.SpeechSynthesisUtterance : null,
) {
  let status = { available: Boolean(synthesis && Utterance), fallback: false };
  const listeners = new Set();

  function selectVoice(selectedId = "") {
    const voices = synthesis?.getVoices?.() ?? [];
    const selected = selectedId ? voices.find((voice) => voiceId(voice) === selectedId) : null;
    const automatic = englishVoices(voices).find((voice) => voice.localService !== false);
    const voice = selected ?? automatic;
    status = { available: Boolean(synthesis && Utterance), fallback: Boolean(voice && voice.lang?.toLowerCase() !== "en-gb") };
    return voice;
  }

  synthesis?.addEventListener?.("voiceschanged", () => {
    selectVoice();
    listeners.forEach((listener) => listener());
  });

  return {
    loadVoices: selectVoice,
    getVoices() {
      return englishVoices(synthesis?.getVoices?.() ?? []).map((voice) => ({
        id: voiceId(voice),
        name: voice.name,
        lang: voice.lang,
        recommended: isRecommendedVoice(voice),
      }));
    },
    onVoicesChanged(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    speak(text, { rate = 0.9, voiceId: selectedId = "" } = {}) {
      if (!synthesis || !Utterance || !String(text).trim()) {
        status = { available: false, fallback: false };
        return false;
      }
      const voice = selectVoice(selectedId);
      const utterance = new Utterance(String(text));
      utterance.lang = voice?.lang || "en-GB";
      utterance.voice = voice ?? null;
      utterance.rate = rate;
      synthesis.cancel();
      synthesis.speak(utterance);
      return true;
    },
    stop() { synthesis?.cancel?.(); },
    getStatus() { return { ...status }; },
  };
}
