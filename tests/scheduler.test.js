import { describe, expect, it } from "vitest";
import { INTERVALS, isDue, rateProgress } from "../src/domain/scheduler.js";

const now = Date.UTC(2026, 7, 29);

describe("review scheduler", () => {
  it("moves a new known word to the five-minute stage", () => {
    const next = rateProgress(undefined, "known", now);
    expect(next).toMatchObject({ stage: 0, wrong: false, knownStreak: 0, knownCount: 1 });
    expect(next.nextReviewAt).toBe(now + 5 * 60_000);
  });

  it("retreats a fuzzy word by one stage and marks it wrong", () => {
    const next = rateProgress({ stage: 5, wrong: false, knownStreak: 0 }, "fuzzy", now);
    expect(next).toMatchObject({ stage: 4, wrong: true, knownStreak: 0, fuzzyCount: 1 });
    expect(next.nextReviewAt).toBe(now + INTERVALS[4]);
  });

  it("resets forgotten words and marks them wrong", () => {
    const next = rateProgress({ stage: 7, wrong: false, knownStreak: 0 }, "forgot", now);
    expect(next).toMatchObject({ stage: 0, wrong: true, knownStreak: 0, forgotCount: 1 });
  });

  it("removes a wrong word after three consecutive known ratings", () => {
    const next = rateProgress({ stage: 2, wrong: true, knownStreak: 2 }, "known", now);
    expect(next).toMatchObject({ stage: 3, wrong: false, knownStreak: 0 });
  });

  it("keeps the last stage on a sixty-day interval", () => {
    const next = rateProgress({ stage: 9, wrong: false, knownStreak: 0 }, "known", now);
    expect(next.stage).toBe(9);
    expect(next.nextReviewAt).toBe(now + INTERVALS[9]);
  });

  it("treats only learned records at or before now as due", () => {
    expect(isDue(undefined, now)).toBe(false);
    expect(isDue({ stage: 0, nextReviewAt: now }, now)).toBe(true);
    expect(isDue({ stage: 0, nextReviewAt: now + 1 }, now)).toBe(false);
  });

  it("rejects unknown ratings", () => {
    expect(() => rateProgress(undefined, "easy", now)).toThrow("Unknown rating");
  });
});
