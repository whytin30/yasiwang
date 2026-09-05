import "fake-indexeddb/auto";
import { openDB } from "idb";
import { describe, expect, it } from "vitest";
import { createProgressStore } from "../src/data/progress-store.js";

function makeStore(dbName = `test-${crypto.randomUUID()}`) {
  return createProgressStore({ dbName });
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
    expect(await store.getSettings()).toMatchObject({ autoplay: false, speechRate: 0.8, voiceId: "com.apple.voice.samantha", onlinePlaybackRate: 1 });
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

  it("preserves both independent flag changes when star and exclude writes start together", async () => {
    const store = makeStore();
    await store.init();

    await Promise.all([
      store.setStarred("w-concurrent", true),
      store.setExcluded("w-concurrent", true, 1234),
    ]);

    expect((await store.getAllWordFlags())["w-concurrent"]).toEqual({
      starred: true,
      excluded: true,
      excludedAt: 1234,
    });
  });

  it("upgrades a version-1 database without rewriting progress and makes word flags usable", async () => {
    const dbName = `legacy-${crypto.randomUUID()}`;
    const legacyDatabase = await openDB(dbName, 1, {
      upgrade(database) {
        for (const name of ["progress", "settings", "dailyStats", "meta"]) {
          database.createObjectStore(name);
        }
      },
    });
    const legacyProgress = { stage: 4, wrong: true, knownStreak: 1, nextReviewAt: 5678 };
    await legacyDatabase.put("progress", legacyProgress, "w-legacy");
    legacyDatabase.close();

    const store = makeStore(dbName);
    await store.init();
    await store.setStarred("w-legacy", true);

    expect((await store.getAllProgress())["w-legacy"]).toEqual(legacyProgress);
    expect((await store.getAllWordFlags())["w-legacy"]).toEqual({
      starred: true,
      excluded: false,
      excludedAt: null,
    });
  });

  it("treats an omitted wordFlags backup field as empty in the real store", async () => {
    const store = makeStore();
    await store.init();
    await store.setStarred("stale", true);

    await store.replaceFromBackup({
      progress: { restored: { stage: 2, wrong: false, knownStreak: 0 } },
      settings: {},
      dailyStats: {},
      meta: {},
    });
    await store.setExcluded("restored", true, 4321);

    expect(await store.getAllWordFlags()).toEqual({
      restored: { starred: false, excluded: true, excludedAt: 4321 },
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

  it("stores GitHub sync credentials separately from learning backups", async () => {
    const store = makeStore();
    await store.init();
    await store.saveCloudSync({ token: "secret", gistId: "gist-1", auto: true });
    await store.replaceFromBackup({ progress: {}, settings: {}, dailyStats: {}, meta: {}, wordFlags: {} });

    expect(await store.getCloudSync()).toMatchObject({ token: "secret", gistId: "gist-1", auto: true });

    await store.clearAll();
    expect(await store.getCloudSync()).toMatchObject({ token: "secret", gistId: "gist-1", auto: true });
  });
});
