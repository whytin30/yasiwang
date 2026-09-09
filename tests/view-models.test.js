import { describe, expect, it } from "vitest";
import {
  buildMasteredRows,
  buildStarredRows,
  buildStatsModel,
  buildWrongRows,
  summarizeLists,
  studyCardModel,
} from "../src/ui/view-models.js";

const now = Date.UTC(2026, 7, 29);
const catalog = {
  lists: [
    { id: "3.2", name: "3.2", wordIds: ["a", "b"] },
    { id: "3.3-1", name: "3.3-1", wordIds: ["b", "c"] },
  ],
  words: {
    a: { id: "a", word: "hotel", phonetic: "həʊˈtel", definition: "酒店", listIds: ["3.2"] },
    b: { id: "b", word: "62126611", phonetic: "", definition: "", listIds: ["3.2", "3.3-1"] },
    c: { id: "c", word: "town", phonetic: "taʊn", definition: "城镇", listIds: ["3.3-1"] },
  },
};
const progress = {
  a: { stage: 2, wrong: true, nextReviewAt: now - 1, fuzzyCount: 2, forgotCount: 3 },
  b: { stage: 1, wrong: false, nextReviewAt: now + 1, fuzzyCount: 1, forgotCount: 0 },
};

describe("view models", () => {
  it("summarizes list totals, learned words, due words, and completion", () => {
    expect(summarizeLists(catalog, progress, undefined, now)).toEqual([
      expect.objectContaining({ id: "3.2", total: 2, learned: 2, due: 1, completion: 100 }),
      expect.objectContaining({ id: "3.3-1", total: 2, learned: 1, due: 0, completion: 50 }),
    ]);
  });

  it("keeps answer text off the front and explains a missing definition on reveal", () => {
    expect(studyCardModel(catalog.words.b, false)).toEqual({ revealed: false });
    expect(studyCardModel(catalog.words.b, true)).toMatchObject({
      revealed: true, word: "62126611", phonetic: "", definition: "原表未提供中文释义",
    });
  });

  it("builds one global wrong row with all source lists", () => {
    expect(buildWrongRows(catalog, progress, undefined, now)).toEqual([
      expect.objectContaining({ id: "a", word: "hotel", listIds: ["3.2"], due: true, errorCount: 5 }),
    ]);
  });

  it("summarizes current wrong words and lifetime error counts for each list", () => {
    expect(summarizeLists(catalog, progress, undefined, now)).toEqual([
      expect.objectContaining({ id: "3.2", wrong: 1, errorCount: 6, wrongIds: ["a"] }),
      expect.objectContaining({ id: "3.3-1", wrong: 0, errorCount: 1, wrongIds: [] }),
    ]);
  });

  it("removes mastered words from due and wrong collection counts", () => {
    const wordFlagsById = { a: { starred: true, excluded: true } };

    expect(summarizeLists(catalog, progress, wordFlagsById, now)[0]).toMatchObject({ due: 0, wrong: 0, wrongIds: [], errorCount: 6 });
    expect(buildWrongRows(catalog, progress, wordFlagsById, now)).toEqual([]);
  });

  it("keeps mastered starred rows visible but excludes them from starred practice", () => {
    const wordFlagsById = {
      a: { starred: true, excluded: true },
      b: { starred: true, excluded: false },
    };

    expect(buildStarredRows(catalog, progress, wordFlagsById, now)).toEqual({
      rows: [
        { id: "a", word: "hotel", definition: "\u9152\u5e97", phonetic: "h\u0259\u028a\u02c8tel", starred: true, excluded: true, due: true },
        { id: "b", word: "62126611", definition: "", phonetic: "", starred: true, excluded: false, due: false },
      ],
      practiceIds: ["b"],
    });
  });

  it("finds mastered words by English or Chinese text", () => {
    const wordFlagsById = { a: { starred: false, excluded: true } };

    expect(buildMasteredRows(catalog, progress, wordFlagsById, "HOT")).toEqual([
      { id: "a", word: "hotel", definition: "\u9152\u5e97", phonetic: "h\u0259\u028a\u02c8tel", starred: false, excluded: true, due: true },
    ]);
    expect(buildMasteredRows(catalog, progress, wordFlagsById, "\u9152\u5e97")).toHaveLength(1);
  });

  it("builds stage totals and seven calendar days with zero-filled gaps", () => {
    const stats = buildStatsModel(catalog, progress, { "2026-08-29": { ratings: 4 } }, now);
    expect(stats).toMatchObject({ learned: 2, wrong: 1, stageCounts: { 1: 1, 2: 1 } });
    expect(stats.activity).toHaveLength(7);
    expect(stats.activity.at(-1)).toEqual({ date: "2026-08-29", ratings: 4 });
  });
});
