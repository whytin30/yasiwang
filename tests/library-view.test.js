import { describe, expect, it } from "vitest";
import { renderLibrary } from "../src/ui/library-view.js";

function fakeContainer() {
  const node = { addEventListener() {} };
  return {
    innerHTML: "",
    querySelector() { return node; },
    querySelectorAll() { return []; },
  };
}

describe("library view", () => {
  it("passes its supplied time through to list summaries", () => {
    const container = fakeContainer();
    renderLibrary(container, {
      catalog: {
        lists: [{ id: "list", name: "List", wordIds: ["word"] }],
        words: { word: { id: "word", word: "hotel" } },
      },
      progress: { word: { stage: 1, wrong: false, nextReviewAt: 1 } },
      selectedListId: "list",
      now: 0,
    }, { closeList() {}, startList() {}, startGlobal() {}, openList() {} });

    expect(container.innerHTML).toContain(`<span><b>0</b> \u5f85\u590d\u4e60`);
  });

  it("uses live word flags for quick-entry counts and library summaries", () => {
    const container = fakeContainer();
    renderLibrary(container, {
      catalog: {
        lists: [{ id: "list", name: "List", wordIds: ["active", "mastered"] }],
        words: {
          active: { id: "active", word: "hotel" },
          mastered: { id: "mastered", word: "museum" },
        },
      },
      progress: {
        active: { stage: 1, wrong: false, nextReviewAt: 0 },
        mastered: { stage: 1, wrong: true, nextReviewAt: 0 },
      },
      wordFlags: {
        active: { starred: true, excluded: false },
        mastered: { starred: true, excluded: true },
      },
      selectedListId: null,
      now: 0,
    }, { closeList() {}, startList() {}, startGlobal() {}, openList() {}, openStarred() {}, openMastered() {} });

    expect(container.innerHTML).toContain('data-open-starred');
    expect(container.innerHTML).toContain('data-open-mastered');
    expect(container.innerHTML).toContain("<small>2 个单词</small>");
    expect(container.innerHTML).toContain("<small>1 个单词</small>");
    expect(container.innerHTML).toContain('<span class="list-meta">1 / 1');
    expect(container.innerHTML).toContain('<strong>1</strong>');
  });

  it("ignores flagged IDs that are not present in the current catalog", () => {
    const container = fakeContainer();
    renderLibrary(container, {
      catalog: {
        lists: [],
        words: { hotel: { id: "hotel", word: "hotel" } },
      },
      progress: {},
      wordFlags: {
        hotel: { starred: true, excluded: false },
        removedFromCatalog: { starred: true, excluded: true },
      },
      selectedListId: null,
      now: 0,
    }, { closeList() {}, startList() {}, startGlobal() {}, openList() {}, openStarred() {}, openMastered() {} });

    expect(container.innerHTML).toContain("<small>1 个单词</small>");
    expect(container.innerHTML).toContain("<small>0 个单词</small>");
  });
});
