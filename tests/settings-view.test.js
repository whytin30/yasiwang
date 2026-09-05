import { describe, expect, it } from "vitest";
import { renderSettings } from "../src/ui/settings-view.js";

function fakeContainer() {
  const nodes = new Map();
  return {
    innerHTML: "",
    nodes,
    querySelector(selector) {
      if (!nodes.has(selector)) nodes.set(selector, { addEventListener() {}, click() {}, files: [], value: "" });
      return nodes.get(selector);
    },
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

  it("shows online accent controls and private Gist sync without rendering the saved token", () => {
    const container = fakeContainer();
    renderSettings(container, { autoplay: true, speechRate: 0.9, voiceId: "", audioEngine: "online", accent: "en-GB" }, {
      save() {}, previewVoice() {}, exportBackup() {}, importBackup() {}, clear() {}, clearAudioCache() {}, openAttributions() {},
      saveCloudSync() {}, testCloudSync() {}, pushCloud() {}, pullCloud() {},
    }, [], { count: 0, bytes: 0 }, { token: "must-not-render", gistId: "gist-1", auto: true, lastSyncedAt: 0 });

    expect(container.innerHTML).toContain("在线真人发音");
    expect(container.innerHTML).toContain('value="en-GB" selected');
    expect(container.innerHTML).toContain("GitHub Gist");
    expect(container.innerHTML).toContain('value="gist-1"');
    expect(container.innerHTML).not.toContain("must-not-render");
    expect(container.nodes.get("[data-cloud-token]").value).toBe("must-not-render");
  });

  it("offers a separate playback-speed selector for online recordings", () => {
    const container = fakeContainer();
    renderSettings(container, { autoplay: true, speechRate: 0.9, voiceId: "", audioEngine: "online", accent: "en-GB", onlinePlaybackRate: 1.5 }, {
      save() {}, previewVoice() {}, exportBackup() {}, importBackup() {}, clear() {}, clearAudioCache() {}, openAttributions() {},
      saveCloudSync() {}, testCloudSync() {}, pushCloud() {}, pullCloud() {},
    });

    expect(container.innerHTML).toContain("真人发音倍速");
    expect(container.innerHTML).toContain('value="1.5" selected');
    expect(container.innerHTML).toContain("data-online-rate");
  });
});
