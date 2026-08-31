import { describe, expect, it } from "vitest";
import { renderStudy } from "../src/ui/study-view.js";

function fakeContainer() {
  const node = { addEventListener() {} };
  return {
    innerHTML: "",
    querySelector() { return node; },
    querySelectorAll() { return []; },
  };
}

describe("study view", () => {
  it("places a large replay action below the word card, outside the top toolbar", () => {
    const container = fakeContainer();
    renderStudy(container, {
      word: { word: "hotel", definition: "酒店", phonetic: "həʊˈtel" },
      revealed: false,
      index: 0,
      total: 10,
    }, { exit() {}, replay() {}, reveal() {}, rate() {} });

    const toolbar = container.innerHTML.match(/<div class="study-toolbar">([\s\S]*?)<\/div>/)?.[1];
    const cardStart = container.innerHTML.indexOf('class="word-card');
    const cardEnd = container.innerHTML.indexOf("</button>", cardStart);
    const replay = container.innerHTML.indexOf("data-replay");

    expect(toolbar).not.toContain("data-replay");
    expect(replay).toBeGreaterThan(cardEnd);
    expect(container.innerHTML).toContain("再听一次");
  });
});
