// @vitest-environment happy-dom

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
    const starControls = [];
    const excludeControls = [];
    renderStudy(container, {
      word: { id: "hotel", word: "hotel", definition: "\u9152\u5e97", phonetic: "h\u0259\u028a\u02c8tel", starred: true },
      revealed: true,
      index: 0,
      total: 1,
    }, {
      exit() {}, replay() {}, reveal() {}, rate() {},
      toggleStar(id, control) { starred.push(id); starControls.push(control); },
      exclude(id, control) { excluded.push(id); excludeControls.push(control); },
    });

    expect(container.innerHTML).toContain('data-star aria-pressed="true"');
    expect(container.innerHTML).toContain("\u2605 \u5df2\u6536\u85cf");
    expect(container.innerHTML).toContain("data-exclude");

    container.click("[data-star]");
    container.click("[data-exclude]");

    expect(starred).toEqual(["hotel"]);
    expect(excluded).toEqual(["hotel"]);
    expect(starControls).toEqual([container.querySelector("[data-star]")]);
    expect(excludeControls).toEqual([container.querySelector("[data-exclude]")]);
  });

  it("places an accessible star beside the revealed English answer without nesting controls", () => {
    const container = document.createElement("div");
    renderStudy(container, {
      word: { id: "hotel", word: "hotel", definition: "酒店", phonetic: "həʊˈtel", starred: true },
      revealed: true,
      index: 0,
      total: 1,
    }, {
      exit() {}, replay() {}, reveal() {}, rate() {}, toggleStar() {}, exclude() {},
    });

    const word = container.querySelector(".answer-word");
    const answerRow = word.closest(".answer-word-row");
    const star = answerRow?.querySelector("[data-star]");
    const card = container.querySelector(".word-card");
    const replay = container.querySelector("[data-replay]");

    expect(star?.getAttribute("aria-label")).toBe("取消收藏 hotel");
    expect(star?.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector("button button")).toBeNull();
    expect(card.compareDocumentPosition(replay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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
