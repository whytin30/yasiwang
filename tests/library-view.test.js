// @vitest-environment happy-dom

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

  it("shows per-list error statistics and starts all current wrong words in the selected list", () => {
    const container = document.createElement("div");
    const practiced = [];
    renderLibrary(container, {
      catalog: {
        lists: [{ id: "list", name: "List", wordIds: ["due", "later", "mastered"] }],
        words: {
          due: { id: "due", word: "hotel" },
          later: { id: "later", word: "museum" },
          mastered: { id: "mastered", word: "town" },
        },
      },
      progress: {
        due: { wrong: true, nextReviewAt: 0, fuzzyCount: 1, forgotCount: 2 },
        later: { wrong: true, nextReviewAt: 999, fuzzyCount: 2, forgotCount: 0 },
        mastered: { wrong: true, nextReviewAt: 0, fuzzyCount: 0, forgotCount: 4 },
      },
      wordFlags: { mastered: { excluded: true } },
      selectedListId: "list",
      now: 1,
    }, {
      closeList() {}, startList() {}, startGlobal() {}, openList() {},
      startListWrong(ids) { practiced.push(ids); },
    });

    expect(container.textContent).toContain("当前错词 2");
    expect(container.textContent).toContain("累计错误 9 次");
    const button = container.querySelector("[data-start-wrong]");
    expect(button?.textContent).toContain("练习本 List 错词 (2)");
    button.click();
    expect(practiced).toEqual([["due", "later"]]);
  });
});
