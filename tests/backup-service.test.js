import { describe, expect, it } from "vitest";
import { createBackup, validateBackup } from "../src/services/backup-service.js";

describe("backup service", () => {
  it("round-trips versioned global progress and list metadata", () => {
    const backup = createBackup(
      { progress: { hotel: { stage: 3, wrong: false, knownStreak: 0 } }, settings: {}, dailyStats: {}, meta: {} },
      { catalogVersion: "v1", listIds: ["3.2", "3.3-5"] },
      Date.UTC(2026, 7, 29),
    );
    const result = validateBackup(backup, { version: "v1", words: { hotel: {}, town: {} } });
    expect(result).toMatchObject({ matchedWordCount: 1, missingWordCount: 0, newCatalogWordCount: 1 });
    expect(backup.listIds).toEqual(["3.2", "3.3-5"]);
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
});
