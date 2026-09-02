import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createProgressStore } from "../src/data/progress-store.js";

function makeStore() {
  return createProgressStore({ dbName: `test-${crypto.randomUUID()}` });
}

describe("progress store", () => {
  it("atomically saves a rating and one daily event", async () => {
    const store = makeStore();
    await store.init();
    await store.rate("w-hotel", "known", Date.UTC(2026, 7, 29));
    expect((await store.getAllProgress())["w-hotel"].stage).toBe(0);
    expect(Object.values(await store.getDailyStats())[0].ratings).toBe(1);
  });

  it("persists progress and merges settings across store instances", async () => {
    const store = makeStore();
    await store.init();
    await store.rate("w-hotel", "forgot", 1000);
    await store.saveSettings({ autoplay: false });
    await store.saveSettings({ speechRate: 0.8, voiceId: "com.apple.voice.samantha" });
    expect(await store.getSettings()).toMatchObject({ autoplay: false, speechRate: 0.8, voiceId: "com.apple.voice.samantha" });
    expect((await store.getAllProgress())["w-hotel"].wrong).toBe(true);
  });

  it("persists independent starred and excluded word flags", async () => {
    const store = makeStore();
    await store.init();
    await store.setStarred("w-new", true);
    await store.setExcluded("w-new", true, 1234);
    expect(await store.getAllProgress()).toEqual({});
    expect((await store.getAllWordFlags())["w-new"]).toEqual({
      starred: true, excluded: true, excludedAt: 1234,
    });
    await store.setExcluded("w-new", false, 9999);
    expect((await store.getAllWordFlags())["w-new"]).toEqual({
      starred: true, excluded: false, excludedAt: null,
    });
  });

  it("replaces and clears all user data", async () => {
    const store = makeStore();
    await store.init();
    await store.replaceFromBackup({
      progress: { restored: { stage: 3, wrong: false, knownStreak: 0 } },
      settings: { autoplay: true },
      dailyStats: { "2026-08-29": { ratings: 7 } },
      meta: { completedSessions: 7 },
      wordFlags: { restored: { starred: true, excluded: true, excludedAt: 1234 } },
    });
    expect(Object.keys(await store.getAllProgress())).toEqual(["restored"]);
    expect(await store.getAllWordFlags()).toEqual({
      restored: { starred: true, excluded: true, excludedAt: 1234 },
    });
    await store.clearAll();
    expect(await store.getAllProgress()).toEqual({});
    expect(await store.getDailyStats()).toEqual({});
    expect(await store.getAllWordFlags()).toEqual({});
  });

  it("removes a word from the wrong collection without changing its stage", async () => {
    const store = makeStore();
    await store.init();
    await store.rate("w-hotel", "forgot", 1000);
    await store.removeWrong("w-hotel");
    expect((await store.getAllProgress())["w-hotel"]).toMatchObject({ stage: 0, wrong: false, knownStreak: 0 });
  });
});
