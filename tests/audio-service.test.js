import { describe, expect, it, vi } from "vitest";
import { createAudioService } from "../src/services/audio-service.js";

function FakeAudio() { this.addEventListener = (name, callback) => { this[name] = callback; }; this.pause = vi.fn(); this.load = vi.fn(); this.play = vi.fn().mockResolvedValue(); }
describe("audio service", () => {
  it("uses dictionary audio when a manifest entry plays", async () => {
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const audio = createAudioService({ manifest: { entries: { hotel: { path: "/audio/words/hotel.mp3" } } }, fallbackSpeech, AudioCtor: FakeAudio, cacheStorage: null });
    await expect(audio.play({ id: "hotel", word: "hotel" })).resolves.toBe("dictionary");
    expect(fallbackSpeech.speak).not.toHaveBeenCalled();
  });
  it("falls back once and deletes a failed cached entry", async () => {
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const cache = { delete: vi.fn() };
    function FailedAudio() { this.addEventListener = (name, callback) => { this[name] = callback; }; this.pause = vi.fn(); this.play = vi.fn().mockRejectedValue(new Error("blocked")); }
    const audio = createAudioService({ manifest: { entries: { hotel: { path: "/audio/words/hotel.mp3" } } }, fallbackSpeech, AudioCtor: FailedAudio, cacheStorage: { open: vi.fn().mockResolvedValue(cache) } });
    await expect(audio.play({ id: "hotel", word: "hotel" })).resolves.toBe("system");
    expect(fallbackSpeech.speak).toHaveBeenCalledTimes(1);
    expect(cache.delete).toHaveBeenCalledTimes(1);
  });
  it("pauses prior dictionary audio before playing another word", async () => {
    const created = []; function RecordingAudio() { FakeAudio.call(this); created.push(this); }
    const audio = createAudioService({ manifest: { entries: { one: { path: "/audio/words/one.mp3" }, two: { path: "/audio/words/two.mp3" } } }, fallbackSpeech: { speak: vi.fn(), stop: vi.fn() }, AudioCtor: RecordingAudio, cacheStorage: null });
    await audio.play({ id: "one", word: "one" }); await audio.play({ id: "two", word: "two" });
    expect(created[0].pause).toHaveBeenCalled();
  });
  it("falls back once when a decode error fires after playback starts", async () => {
    const created = []; function EventAudio() { FakeAudio.call(this); created.push(this); }
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const audio = createAudioService({ manifest: { entries: { hotel: { path: "/audio/words/hotel.mp3" } } }, fallbackSpeech, AudioCtor: EventAudio, cacheStorage: null });
    await audio.play({ id: "hotel", word: "hotel" });
    await created[0].error(); await created[0].error();
    expect(fallbackSpeech.speak).toHaveBeenCalledTimes(1);
  });

  it("uses Youdao online British pronunciation when requested and no bundled recording exists", async () => {
    const created = [];
    function RecordingAudio(url) { FakeAudio.call(this); this.src = url; created.push(this); }
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const audio = createAudioService({ manifest: { entries: {} }, fallbackSpeech, AudioCtor: RecordingAudio, cacheStorage: null });

    await expect(audio.play({ id: "hello", word: "hello world" }, { engine: "online", accent: "en-GB", playbackRate: 1.5 })).resolves.toBe("online");

    expect(created[0].src).toBe("https://dict.youdao.com/dictvoice?audio=hello%20world&type=1");
    expect(created[0].playbackRate).toBe(1.5);
    expect(fallbackSpeech.speak).not.toHaveBeenCalled();
  });

  it("uses American online pronunciation type 2 and falls back to system speech on failure", async () => {
    function FailedOnlineAudio(url) { FakeAudio.call(this); this.src = url; this.play = vi.fn().mockRejectedValue(new Error("offline")); }
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const audio = createAudioService({ manifest: { entries: {} }, fallbackSpeech, AudioCtor: FailedOnlineAudio, cacheStorage: null });

    await expect(audio.play({ id: "color", word: "color" }, { engine: "online", accent: "en-US" })).resolves.toBe("system");

    expect(fallbackSpeech.speak).toHaveBeenCalledWith("color", expect.objectContaining({ accent: "en-US" }));
  });

  it("bypasses network audio when the system engine is selected", async () => {
    const AudioCtor = vi.fn(FakeAudio);
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const audio = createAudioService({ manifest: { entries: {} }, fallbackSpeech, AudioCtor, cacheStorage: null });

    await expect(audio.play({ id: "hotel", word: "hotel" }, { engine: "system" })).resolves.toBe("system");

    expect(AudioCtor).not.toHaveBeenCalled();
  });

  it("preloads a pending online recording and reuses that exact audio object on play", async () => {
    const created = [];
    function RecordingAudio(url) { FakeAudio.call(this); this.src = url; created.push(this); }
    const audio = createAudioService({ manifest: { entries: {} }, fallbackSpeech: { speak: vi.fn(), stop: vi.fn() }, AudioCtor: RecordingAudio, cacheStorage: null });
    const word = { id: "hotel", word: "hotel" };
    const options = { engine: "online", accent: "en-GB", playbackRate: 1.2 };

    expect(audio.preload(word, options)).toBe(true);
    expect(created).toHaveLength(1);
    expect(created[0].preload).toBe("auto");
    expect(created[0].load).toHaveBeenCalledTimes(1);

    await expect(audio.play(word, options)).resolves.toBe("online");
    expect(created).toHaveLength(1);
    expect(created[0].play).toHaveBeenCalledTimes(1);
  });

  it("normalizes punctuation that makes phrase pronunciation endpoints fail", async () => {
    const created = [];
    function RecordingAudio(url) { FakeAudio.call(this); this.src = url; created.push(this); }
    const audio = createAudioService({ manifest: { entries: {} }, fallbackSpeech: { speak: vi.fn(), stop: vi.fn() }, AudioCtor: RecordingAudio, cacheStorage: null });

    await audio.play({ id: "phrase", word: "RA(research assistant), full-time" }, { engine: "online", accent: "en-GB" });

    expect(created[0].src).toBe("https://dict.youdao.com/dictvoice?audio=RA%20research%20assistant%20full%20time&type=1");
  });

  it("falls back immediately when an online preload failed before play", async () => {
    const created = [];
    function RecordingAudio(url) { FakeAudio.call(this); this.src = url; created.push(this); }
    const fallbackSpeech = { speak: vi.fn(), stop: vi.fn() };
    const audio = createAudioService({ manifest: { entries: {} }, fallbackSpeech, AudioCtor: RecordingAudio, cacheStorage: null });
    const word = { id: "phrase", word: "unavailable phrase" };
    const options = { engine: "online", accent: "en-GB" };

    audio.preload(word, options);
    created[0].error();

    await expect(audio.play(word, options)).resolves.toBe("system");
    expect(fallbackSpeech.speak).toHaveBeenCalledWith("unavailable phrase", options);
    expect(created).toHaveLength(1);
  });
});
