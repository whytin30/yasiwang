import { describe, expect, it } from "vitest";
import { createBackup, restoreBackup, validateBackup } from "../src/services/backup-service.js";

describe("backup service", () => {
  it("round-trips versioned global progress and list metadata", () => {
    const backup = createBackup(
      {
        progress: { hotel: { stage: 3, wrong: false, knownStreak: 0 } },
        wordFlags: { hotel: { starred: true, excluded: true, excludedAt: 1234 } },
        settings: {}, dailyStats: {}, meta: {},
      },
      { catalogVersion: "v1", listIds: ["3.2", "3.3-5"] },
      Date.UTC(2026, 7, 29),
    );
    const result = validateBackup(backup, { version: "v1", words: { hotel: {}, town: {} } });
    expect(result).toMatchObject({ matchedWordCount: 1, missingWordCount: 0, newCatalogWordCount: 1 });
    expect(backup.formatVersion).toBe(2);
    expect(result.data.wordFlags).toEqual({ hotel: { starred: true, excluded: true, excludedAt: 1234 } });
    expect(backup.listIds).toEqual(["3.2", "3.3-5"]);
  });

  it("counts flag-only IDs as missing catalog words", () => {
    const backup = createBackup(
      { progress: {}, wordFlags: { unknown: { starred: true, excluded: false, excludedAt: null } }, settings: {}, dailyStats: {}, meta: {} },
      { catalogVersion: "v1", listIds: [] },
      0,
    );
    expect(validateBackup(backup, { version: "v1", words: { hotel: {} } })).toMatchObject({
      matchedWordCount: 0,
      missingWordCount: 1,
      newCatalogWordCount: 1,
    });
  });

  it("omits fully default flag records from version-2 exports", () => {
    const backup = createBackup(
      {
        progress: {},
        wordFlags: {
          hotel: { starred: false, excluded: false, excludedAt: null },
          museum: { starred: true, excluded: false, excludedAt: null },
        },
        settings: {}, dailyStats: {}, meta: {},
      },
      { catalogVersion: "v1", listIds: [] },
      0,
    );

    expect(backup.wordFlags).toEqual({
      museum: { starred: true, excluded: false, excludedAt: null },
    });
  });

  it("counts the original ID union but returns and restores only own catalog IDs", async () => {
    const backup = createBackup(
      {
        progress: {
          hotel: { stage: 3 },
          unknownShared: { stage: 2 },
        },
        wordFlags: {
          hotel: { starred: true, excluded: false, excludedAt: null },
          unknownShared: { starred: true, excluded: false, excludedAt: null },
          unknownFlag: { starred: false, excluded: true, excludedAt: 1234 },
        },
        settings: {}, dailyStats: {}, meta: {},
      },
      { catalogVersion: "v1", listIds: [] },
      0,
    );
    const result = validateBackup(backup, { version: "v1", words: { hotel: null } });

    expect(result).toMatchObject({
      matchedWordCount: 1,
      missingWordCount: 2,
      newCatalogWordCount: 0,
    });
    expect(result.data.progress).toEqual({ hotel: { stage: 3 } });
    expect(result.data.wordFlags).toEqual({
      hotel: { starred: true, excluded: false, excludedAt: null },
    });

    const restored = [];
    await restoreBackup({ replaceFromBackup: async (data) => restored.push(data) }, result);
    expect(restored[0].progress).toEqual({ hotel: { stage: 3 } });
    expect(restored[0].wordFlags).toEqual({
      hotel: { starred: true, excluded: false, excludedAt: null },
    });
  });

  it("rejects malformed stages and unsupported versions", () => {
    const valid = createBackup(
      { progress: { hotel: { stage: 3 } }, settings: {}, dailyStats: {}, meta: {} },
      { catalogVersion: "v1", listIds: [] },
      0,
    );
    expect(() => validateBackup({ ...valid, formatVersion: 99 }, { version: "v1", words: {} })).toThrow("Unsupported backup");
    expect(() => validateBackup({ ...valid, progress: { hotel: { stage: 22 } } }, { version: "v1", words: {} })).toThrow("Invalid stage");
  });

  it("rejects invalid flag booleans and timestamps", () => {
    const valid = createBackup(
      { progress: {}, wordFlags: { hotel: { starred: true, excluded: false, excludedAt: null } }, settings: {}, dailyStats: {}, meta: {} },
      { catalogVersion: "v1", listIds: [] },
      0,
    );
    expect(() => validateBackup({ ...valid, wordFlags: { hotel: { starred: "yes", excluded: false, excludedAt: null } } }, { version: "v1", words: {} })).toThrow("Invalid starred");
    expect(() => validateBackup({ ...valid, wordFlags: { hotel: { starred: true, excluded: "no", excludedAt: null } } }, { version: "v1", words: {} })).toThrow("Invalid excluded");
    expect(() => validateBackup({ ...valid, wordFlags: { hotel: { starred: true, excluded: false, excludedAt: "1234" } } }, { version: "v1", words: {} })).toThrow("Invalid excludedAt");
  });

  it("normalizes a valid hand-written version-1 backup with empty flags", () => {
    const oldBackup = {
      formatVersion: 1,
      catalogVersion: "v1",
      listIds: [],
      exportedAt: new Date(0).toISOString(),
      progress: {}, settings: {}, dailyStats: {}, meta: {},
    };
    expect(validateBackup(oldBackup, { version: "v1", words: {} }).data.wordFlags).toEqual({});
  });

  it("restores flags from a validated backup", async () => {
    const calls = [];
    await restoreBackup({ replaceFromBackup: async (data) => calls.push(data) }, {
      data: { progress: {}, settings: {}, dailyStats: {}, meta: {}, wordFlags: { hotel: { starred: true } } },
    });
    expect(calls[0].wordFlags).toEqual({ hotel: { starred: true } });
  });
});
