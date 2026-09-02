import { describe, expect, it } from "vitest";
import { buildSession } from "../src/domain/session-builder.js";

const catalog = {
  lists: [{ id: "3.2", wordIds: ["new-a", "due-normal", "due-wrong", "new-b"] }],
  words: {
    "new-a": { id: "new-a" },
    "new-b": { id: "new-b" },
    "due-normal": { id: "due-normal" },
    "due-wrong": { id: "due-wrong" },
    "other-due": { id: "other-due" },
  },
};
const now = Date.UTC(2026, 7, 29);
const progressById = {
  "due-normal": { stage: 2, wrong: false, nextReviewAt: now - 1 },
  "due-wrong": { stage: 1, wrong: true, nextReviewAt: now - 1 },
  "other-due": { stage: 1, wrong: false, nextReviewAt: now - 1 },
};

describe("session builder", () => {
  it("puts list-scoped due wrong words first and appends requested new words", () => {
    expect(buildSession({ catalog, progressById, listId: "3.2", newCount: 1, now, rng: () => 0.5 }))
      .toEqual(["due-wrong", "due-normal", "new-a"]);
  });

  it("builds a global session from all due words without new words", () => {
    expect(buildSession({ catalog, progressById, listId: null, newCount: 99, now, rng: () => 0.5 }))
      .toEqual(["due-wrong", "due-normal", "other-due"]);
  });

  it("filters mastered words from list and global review queues without changing active ordering", () => {
    const wordFlagsById = {
      "due-wrong": { starred: false, excluded: true },
      "new-b": { starred: false, excluded: true },
      "due-normal": { starred: true, excluded: false },
    };

    expect(buildSession({ catalog, progressById, wordFlagsById, listId: "3.2", newCount: 2, now, rng: () => 0.5 }))
      .toEqual(["due-normal", "new-a"]);
    expect(buildSession({ catalog, progressById, wordFlagsById, listId: null, newCount: 2, now, rng: () => 0.5 }))
      .toEqual(["due-normal", "other-due"]);
  });

  it("clamps an invalid new count and rejects an unknown list", () => {
    expect(buildSession({ catalog, progressById, listId: "3.2", newCount: -4, now })).toHaveLength(2);
    expect(() => buildSession({ catalog, progressById, listId: "missing", newCount: 1, now })).toThrow("Unknown list");
  });
});
