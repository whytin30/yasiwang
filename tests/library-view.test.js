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
});
