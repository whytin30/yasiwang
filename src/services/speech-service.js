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

function preferredBritishFemale(voices) {
  return voices
    .filter((voice) => voice.lang?.toLowerCase() === "en-gb")
    .map((voice) => {
      const label = `${voice.name ?? ""} ${voice.voiceURI ?? ""}`.toLowerCase();
      const femaleIndex = BRITISH_FEMALE_NAMES.findIndex((name) => label.includes(name));
      const qualityBonus = /premium|enhanced|natural|neural/.test(label) ? 20 : 0;
      return { voice, score: femaleIndex < 0 ? -1 : 100 - femaleIndex + qualityBonus };
    })
    .filter(({ score }) => score >= 0)
    .sort((left, right) => right.score - left.score)[0]?.voice;
}

export function createSpeechService(
  synthesis = typeof window !== "undefined" ? window.speechSynthesis : null,
  Utterance = typeof window !== "undefined" ? window.SpeechSynthesisUtterance : null,
) {
  let status = { available: Boolean(synthesis && Utterance), fallback: false };

  function selectVoice() {
    const voices = synthesis?.getVoices?.() ?? [];
    const british = preferredBritishFemale(voices)
      ?? voices.find((voice) => voice.lang?.toLowerCase() === "en-gb");
    const english = british ?? voices.find((voice) => voice.lang?.toLowerCase().startsWith("en"));
    status = { available: Boolean(synthesis && Utterance), fallback: Boolean(english && !british) };
    return english;
  }

  synthesis?.addEventListener?.("voiceschanged", selectVoice);

  return {
    loadVoices: selectVoice,
    speak(text, { rate = 0.9 } = {}) {
      if (!synthesis || !Utterance || !String(text).trim()) {
        status = { available: false, fallback: false };
        return false;
      }
      const voice = selectVoice();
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
