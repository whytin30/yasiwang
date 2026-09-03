import { describe, expect, it } from "vitest";
import { renderSettings } from "../src/ui/settings-view.js";

function fakeContainer() {
  const node = { addEventListener() {}, click() {}, files: [] };
  return {
    innerHTML: "",
    querySelector() { return node; },
  };
}

describe("settings view", () => {
  it("shows the available system voices and marks the saved choice", () => {
    const container = fakeContainer();
    renderSettings(container, { autoplay: true, speechRate: 0.9, voiceId: "samantha" }, {
      save() {}, previewVoice() {}, exportBackup() {}, importBackup() {}, clear() {}, clearAudioCache() {}, openAttributions() {},
    }, [
      { id: "serena", name: "Serena", lang: "en-GB" },
      { id: "samantha", name: "Samantha", lang: "en-US" },
    ]);

    expect(container.innerHTML).toContain("发音音色");
    expect(container.innerHTML).toContain('data-voice');
    expect(container.innerHTML).toContain('<option value="samantha" selected>');
    expect(container.innerHTML).toContain("试听");
  });

  it("labels high-quality voices as recommended", () => {
    const container = fakeContainer();
    renderSettings(container, { autoplay: true, speechRate: 0.9, voiceId: "" }, {
      save() {}, previewVoice() {}, exportBackup() {}, importBackup() {}, clear() {}, clearAudioCache() {}, openAttributions() {},
    }, [
      { id: "ava-premium", name: "Ava Premium", lang: "en-US", recommended: true },
    ]);

    expect(container.innerHTML).toContain("Ava Premium（en-US） · 高清推荐");
  });

  it("shows cache usage and source controls", () => {
    const container = fakeContainer();
    renderSettings(container, { autoplay: true, speechRate: 0.9, voiceId: "" }, { save() {}, previewVoice() {}, exportBackup() {}, importBackup() {}, clear() {}, clearAudioCache() {}, openAttributions() {} }, [], { count: 2, bytes: 2048 });
    expect(container.innerHTML).toContain("2 条录音");
    expect(container.innerHTML).toContain("2 KB");
    expect(container.innerHTML).toContain("data-attributions");
  });
});
