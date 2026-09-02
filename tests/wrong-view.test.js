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
});
