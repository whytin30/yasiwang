import { describe, expect, it } from "vitest";
import { createSpeechService } from "../src/services/speech-service.js";

function fakeSynthesis(voices) {
  return {
    spoken: [],
    cancelled: 0,
    getVoices: () => voices,
    speak(utterance) { this.spoken.push(utterance); },
    cancel() { this.cancelled += 1; },
    addEventListener() {},
  };
}

describe("speech service", () => {
  it("prefers a British female voice even when a male voice is listed first", () => {
    const male = { name: "Daniel", lang: "en-GB", localService: true };
    const female = { name: "Serena", lang: "en-GB", localService: true };
    const synthesis = fakeSynthesis([male, female]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });

    service.speak("vocabulary");

    expect(synthesis.spoken[0].voice).toBe(female);
  });

  it("prefers a British voice and stops earlier speech", () => {
    const british = { name: "Daniel", lang: "en-GB" };
    const synthesis = fakeSynthesis([{ name: "Samantha", lang: "en-US" }, british]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });
    service.speak("hotel", { rate: 0.8 });
    expect(synthesis.cancelled).toBe(1);
    expect(synthesis.spoken[0]).toMatchObject({ text: "hotel", voice: british, lang: "en-GB", rate: 0.8 });
    expect(service.getStatus()).toMatchObject({ available: true, fallback: false });
  });

  it("uses an English fallback and reports unavailable speech", () => {
    const american = { name: "Samantha", lang: "en-US" };
    const synthesis = fakeSynthesis([american]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });
    service.speak("town");
    expect(service.getStatus()).toMatchObject({ available: true, fallback: true });
    expect(createSpeechService(null, null).getStatus()).toMatchObject({ available: false });
  });

  it("lists English voices with British voices first and honors a chosen voice", () => {
    const daniel = { name: "Daniel", lang: "en-GB", voiceURI: "daniel" };
    const serena = { name: "Serena", lang: "en-GB", voiceURI: "serena" };
    const samantha = { name: "Samantha", lang: "en-US", voiceURI: "samantha" };
    const synthesis = fakeSynthesis([
      samantha,
      { name: "Ting-Ting", lang: "zh-CN", voiceURI: "ting-ting" },
      daniel,
      serena,
    ]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });

    expect(service.getVoices?.().map(({ id }) => id)).toEqual(["serena", "daniel", "samantha"]);
    service.speak("hotel", { voiceId: "samantha" });

    expect(synthesis.spoken[0].voice).toBe(samantha);
  });

  it("prefers a high-quality female voice and marks it as recommended", () => {
    const serena = { name: "Serena", lang: "en-GB", voiceURI: "serena" };
    const ava = { name: "Ava Premium", lang: "en-US", voiceURI: "ava-premium", localService: true };
    const synthesis = fakeSynthesis([serena, ava]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });

    service.speak("vocabulary");

    expect(synthesis.spoken[0].voice).toBe(ava);
    expect(service.getVoices()[0]).toMatchObject({ id: "ava-premium", recommended: true });
  });

  it("does not automatically recommend a remote high-quality voice", () => {
    const remote = { name: "Sonia Neural", lang: "en-GB", voiceURI: "sonia-neural", localService: false };
    const local = { name: "Daniel", lang: "en-GB", voiceURI: "daniel", localService: true };
    const synthesis = fakeSynthesis([remote, local]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });

    service.speak("vocabulary");

    expect(synthesis.spoken[0].voice).toBe(local);
    expect(service.getVoices().find(({ id }) => id === "sonia-neural")).toMatchObject({ recommended: false });
  });

  it("uses the system default instead of automatically selecting a remote-only voice", () => {
    const remote = { name: "Ava Natural", lang: "en-US", voiceURI: "ava-natural", localService: false };
    const synthesis = fakeSynthesis([remote]);
    const service = createSpeechService(synthesis, class { constructor(text) { this.text = text; } });

    service.speak("vocabulary");

    expect(synthesis.spoken[0].voice).toBeNull();
  });
});
