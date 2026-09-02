import { describe, expect, it } from "vitest";
import { renderStudy } from "../src/ui/study-view.js";

function fakeContainer() {
  const nodes = new Map();
  const getNode = (selector) => {
    if (!nodes.has(selector)) {
      const handlers = {};
      nodes.set(selector, {
        addEventListener(event, handler) { handlers[event] = handler; },
        click() { handlers.click?.({ currentTarget: this }); },
      });
    }
    return nodes.get(selector);
  };
  return {
    innerHTML: "",
    querySelector(selector) { return getNode(selector); },
    querySelectorAll() { return []; },
    click(selector) { getNode(selector).click(); },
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

  it("shows revealed-word star and mastered controls and sends the word ID to their callbacks", () => {
    const container = fakeContainer();
    const starred = [];
    const excluded = [];
    renderStudy(container, {
      word: { id: "hotel", word: "hotel", definition: "\u9152\u5e97", phonetic: "h\u0259\u028a\u02c8tel", starred: true },
      revealed: true,
      index: 0,
      total: 1,
    }, {
      exit() {}, replay() {}, reveal() {}, rate() {},
      toggleStar(id) { starred.push(id); },
      exclude(id) { excluded.push(id); },
    });

    expect(container.innerHTML).toContain('data-star aria-pressed="true"');
    expect(container.innerHTML).toContain("\u2605 \u5df2\u6536\u85cf");
    expect(container.innerHTML).toContain("data-exclude");

    container.click("[data-star]");
    container.click("[data-exclude]");

    expect(starred).toEqual(["hotel"]);
    expect(excluded).toEqual(["hotel"]);
  });

  it("keeps word-flag controls hidden until the answer is revealed", () => {
    const container = fakeContainer();
    renderStudy(container, {
      word: { id: "hotel", word: "hotel", definition: "\u9152\u5e97", starred: true },
      revealed: false,
      index: 0,
      total: 1,
    }, { exit() {}, replay() {}, reveal() {}, rate() {}, toggleStar() {}, exclude() {} });

    expect(container.innerHTML).not.toContain("data-star");
    expect(container.innerHTML).not.toContain("data-exclude");
  });
});
