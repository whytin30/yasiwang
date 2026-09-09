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
    expect(container.innerHTML).toContain(">\u2605</button>");
    expect(container.innerHTML).toContain("data-exclude");

    container.click("[data-star]");
    container.click("[data-exclude]");

    expect(starred).toEqual(["hotel"]);
    expect(excluded).toEqual(["hotel"]);
    expect(starControls).toEqual([container.querySelector("[data-star]")]);
    expect(excludeControls).toEqual([container.querySelector("[data-exclude]")]);
  });

  it("places an accessible compact star in the card corner without taking English answer width", () => {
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
    const star = container.querySelector("[data-star]");
    const card = container.querySelector(".word-card");
    const replay = container.querySelector("[data-replay]");

    expect(star?.getAttribute("aria-label")).toBe("取消收藏 hotel");
    expect(star?.getAttribute("aria-pressed")).toBe("true");
    expect(star?.closest(".word-card")).toBe(card);
    expect(word.closest(".answer-word-row")).toBeNull();
    expect(container.querySelector("button button")).toBeNull();
    expect(card.compareDocumentPosition(replay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("groups all three ratings directly above the mastered button at the bottom", () => {
    const container = document.createElement("div");
    renderStudy(container, {
      word: { id: "hotel", word: "hotel", definition: "酒店", starred: false },
      revealed: true,
      index: 0,
      total: 1,
    }, { exit() {}, replay() {}, reveal() {}, rate() {}, toggleStar() {}, exclude() {} });

    const actions = container.querySelector(".study-actions");
    const replay = actions?.querySelector("[data-replay]");
    const ratings = actions?.querySelector(".rating-grid");
    expect(replay).not.toBeNull();
    expect(actions?.querySelectorAll("[data-rating]")).toHaveLength(3);
    expect(actions?.lastElementChild?.matches("[data-exclude]")).toBe(true);
    expect(replay.compareDocumentPosition(ratings) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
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

  it("shows the word's cumulative error count after reveal", () => {
    const container = fakeContainer();
    renderStudy(container, {
      word: { id: "hotel", word: "hotel", definition: "酒店", errorCount: 4 },
      revealed: true,
      index: 0,
      total: 1,
    }, { exit() {}, replay() {}, reveal() {}, rate() {}, toggleStar() {}, exclude() {} });

    expect(container.innerHTML).toContain('class="answer-error-count"');
    expect(container.innerHTML).toContain("累计错误 4 次");
  });
});
