import { describe, expect, it } from "vitest";
import { renderWrong } from "../src/ui/wrong-view.js";

function fakeContainer() {
  return {
    innerHTML: "",
    querySelector() { return { addEventListener() {} }; },
    querySelectorAll() { return []; },
  };
}

describe("wrong view", () => {
  it("passes its supplied time through to wrong-row due status", () => {
    const container = fakeContainer();
    renderWrong(container, {
      catalog: {
        words: { word: { id: "word", word: "hotel", definition: "", phonetic: "", listIds: ["List"] } },
      },
      progress: { word: { stage: 1, wrong: true, nextReviewAt: 1 } },
      now: 0,
    }, { practice() {}, remove() {} });

    expect(container.innerHTML).toContain('data-practice disabled');
  });

  it("omits mastered words from the wrong-word collection", () => {
    const container = fakeContainer();
    renderWrong(container, {
      catalog: {
        words: { word: { id: "word", word: "hotel", definition: "", phonetic: "", listIds: ["List"] } },
      },
      progress: { word: { stage: 1, wrong: true, nextReviewAt: 0 } },
      wordFlags: { word: { starred: false, excluded: true, excludedAt: 1 } },
      now: 1,
    }, { practice() {}, remove() {} });

    expect(container.innerHTML).not.toContain("hotel");
    expect(container.innerHTML).toContain("暂时没有错题");
  });

  it("marks each wrong word with its cumulative error count", () => {
    const container = fakeContainer();
    renderWrong(container, {
      catalog: {
        words: { word: { id: "word", word: "hotel", definition: "酒店", phonetic: "", listIds: ["List"] } },
      },
      progress: { word: { stage: 1, wrong: true, nextReviewAt: 0, fuzzyCount: 2, forgotCount: 3 } },
      now: 1,
    }, { practice() {}, remove() {} });

    expect(container.innerHTML).toContain("累计错误 5 次");
  });
});
