export function createSpeechService(
  synthesis = typeof window !== "undefined" ? window.speechSynthesis : null,
  Utterance = typeof window !== "undefined" ? window.SpeechSynthesisUtterance : null,
) {
  let status = { available: Boolean(synthesis && Utterance), fallback: false };

  function selectVoice() {
    const voices = synthesis?.getVoices?.() ?? [];
    const british = voices.find((voice) => voice.lang?.toLowerCase() === "en-gb");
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
