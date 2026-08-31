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
      save() {}, previewVoice() {}, exportBackup() {}, importBackup() {}, clear() {},
    }, [
      { id: "serena", name: "Serena", lang: "en-GB" },
      { id: "samantha", name: "Samantha", lang: "en-US" },
    ]);

    expect(container.innerHTML).toContain("发音音色");
    expect(container.innerHTML).toContain('data-voice');
    expect(container.innerHTML).toContain('<option value="samantha" selected>');
    expect(container.innerHTML).toContain("试听");
  });
});
